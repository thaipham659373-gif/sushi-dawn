'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, errorText, isApiError } from '@/lib/api';
import { clock } from '@/lib/format';
import type { Order, OrderItem, OrderStatus, Page } from '@/lib/guest-types';
import { uuid } from '@/lib/uuid';
import { useGuest } from '../GuestProvider';
import styles from './orders.module.css';

// Màn "Đơn đã gọi": đơn của cả bàn, mới nhất trước.
// - KH04 GET /guest/current/orders (tải hết các trang).
// - Tự tải lại mỗi 10 giây, khi quay lại tab và khi lượt đổi (SSE). Backend chưa có sự kiện
//   riêng cho đơn nên phải tải lại định kỳ.
// - KH07 POST /guest/current/orders/{id}/cancel: chỉ đơn còn chờ do chính máy này gọi.

const STATUS: Record<OrderStatus, { label: string; tone: string }> = {
  pending: { label: 'Chờ xác nhận', tone: 'amber' },
  approved: { label: 'Bếp đang làm', tone: 'green' },
  completed: { label: 'Đã lên đủ món', tone: 'forest' },
  rejected: { label: 'Không nhận', tone: 'red' },
  cancelled: { label: 'Đã hủy', tone: 'gray' },
};

type Filter = 'all' | 'mine';

export function OrdersScreen() {
  const { session, csrf, refresh, notify, tableCode } = useGuest();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const load = useCallback(async () => {
    try {
      const all: Order[] = [];
      let cursor: string | null = null;
      do {
        const page: Page<Order> = await api<Page<Order>>(
          'GET',
          '/guest/current/orders?limit=50' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''),
        );
        all.push(...page.items);
        cursor = page.nextCursor;
      } while (cursor);
      setOrders(all);
      setLoadError('');
    } catch (error) {
      if (isApiError(error, 401)) return void refresh();
      setLoadError(errorText(error));
    }
  }, [refresh]);

  // Tải lần đầu, mỗi 10 giây, khi quay lại tab, và mỗi khi SSE báo lượt đổi.
  useEffect(() => {
    void load();
  }, [load, session]);
  useEffect(() => {
    const timer = window.setInterval(load, 10_000);
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  const myId = session.device.id;
  const visible = useMemo(
    () => (orders ?? []).filter((order) => filter === 'all' || order.creatorSessionId === myId),
    [orders, filter, myId],
  );
  const mineCount = (orders ?? []).filter((order) => order.creatorSessionId === myId).length;

  async function cancel(order: Order, key: string) {
    try {
      await api('POST', `/guest/current/orders/${order.id}/cancel`, {
        csrf,
        idempotencyKey: key,
        body: { reason: null },
      });
      notify('Đã hủy đơn.');
    } catch (error) {
      notify(errorText(error), { tone: 'error' });
      if (isApiError(error) && error.code.startsWith('CSRF')) void refresh();
    } finally {
      await load();
    }
  }

  return (
    <div className={styles.page}>
      <header className={`${styles.head} fade-up d1`}>
        <h1>Đơn đã gọi</h1>
        <p>
          {session.table.label} · {orders ? `${orders.length} đơn` : 'đang tải…'}
        </p>
      </header>

      <div className={`${styles.chips} fade-up d2`} role="group" aria-label="Lọc đơn">
        <button type="button" className={styles.chip} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
          Cả bàn
        </button>
        <button type="button" className={styles.chip} aria-pressed={filter === 'mine'} onClick={() => setFilter('mine')}>
          Của tôi{mineCount ? ` (${mineCount})` : ''}
        </button>
      </div>

      {loadError && !orders ? (
        <div className={styles.empty}>
          <p>{loadError}</p>
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>
            Tải lại
          </button>
        </div>
      ) : !orders ? (
        <div className={styles.list} aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className={`${styles.card} ${styles.skeleton}`} />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className={`${styles.empty} fade-up d3`}>
          <p>{filter === 'mine' ? 'Bạn chưa gọi đơn nào.' : 'Bàn chưa gọi món nào.'}</p>
          <Link href={`/ban/${encodeURIComponent(tableCode)}/thuc-don`} className="btn btn-ghost">
            Xem thực đơn
          </Link>
        </div>
      ) : (
        <div className={styles.list}>
          {visible.map((order, index) => (
            <OrderCard
              key={order.id}
              order={order}
              mine={order.creatorSessionId === myId}
              canCancel={order.status === 'pending' && order.creatorSessionId === myId && !session.requestedPayment}
              onCancel={cancel}
              delay={index < 6 ? index : 0}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function OrderCard({
  order,
  mine,
  canCancel,
  onCancel,
  delay,
}: {
  order: Order;
  mine: boolean;
  canCancel: boolean;
  onCancel: (order: Order, idempotencyKey: string) => Promise<void>;
  delay: number;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const key = useRef<string | null>(null); // giữ nguyên khi bấm hủy lại sau lỗi mạng
  const status = STATUS[order.status] ?? { label: order.status, tone: 'gray' };
  const portions = order.items.reduce((sum, item) => sum + item.requestedQuantity, 0);
  const inactive = order.status === 'cancelled' || order.status === 'rejected';

  return (
    <article
      className={`${styles.card} ${inactive ? styles.inactive : ''} fade-up`}
      style={{ animationDelay: `${delay * 0.05}s` }}
    >
      <div className={styles.top}>
        <div className={styles.who}>
          <strong>
            {order.guestName ?? 'Nhân viên ghi'}
            {mine ? <span className={styles.me}>bạn</span> : null}
          </strong>
          <span className="num">
            {clock(order.receivedAt)} · {portions} phần
          </span>
        </div>
        <span className={`${styles.status} ${styles[status.tone]}`}>{status.label}</span>
      </div>

      <ul className={styles.items}>
        {order.items.map((item) => (
          <ItemRow key={item.id} item={item} status={order.status} />
        ))}
      </ul>

      {order.note ? <p className={styles.note}>Ghi chú: {order.note}</p> : null}
      {order.status === 'cancelled' && order.cancellationReason && !mine ? (
        <p className={styles.note}>Lý do hủy: {order.cancellationReason}</p>
      ) : null}

      {canCancel ? (
        <div className={styles.actions}>
          {confirming ? (
            <>
              <span>Hủy đơn này?</span>
              <button type="button" className={styles.ghostSmall} onClick={() => setConfirming(false)} disabled={busy}>
                Không
              </button>
              <button
                type="button"
                className={styles.dangerSmall}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  key.current ??= uuid();
                  await onCancel(order, key.current);
                  setBusy(false);
                  setConfirming(false);
                }}
              >
                {busy ? 'Đang hủy…' : 'Hủy đơn'}
              </button>
            </>
          ) : (
            <>
              <span className={styles.hint}>Nhân viên chưa xác nhận nên bạn còn hủy được.</span>
              <button type="button" className={styles.ghostSmall} onClick={() => setConfirming(true)}>
                Hủy đơn
              </button>
            </>
          )}
        </div>
      ) : null}
    </article>
  );
}

function ItemRow({ item, status }: { item: OrderItem; status: OrderStatus }) {
  const decided = status === 'approved' || status === 'completed';
  const toServe = Math.max(0, item.approvedQuantity - item.excludedAfter);
  const short = decided && item.approvedQuantity < item.requestedQuantity;
  const done = decided && toServe > 0 && item.served >= toServe;

  return (
    <li className={styles.item}>
      <div className={styles.itemName}>
        <span>{item.dishNameSnapshot}</span>
        <small>
          {item.portionSpecSnapshot}
          {item.note ? ` · ${item.note}` : ''}
        </small>
        {short ? (
          <small className={styles.warn}>
            Bếp nhận {item.approvedQuantity}/{item.requestedQuantity} phần
          </small>
        ) : null}
        {decided && item.excludedAfter > 0 ? (
          <small className={styles.warn}>Hết món, bớt {item.excludedAfter} phần</small>
        ) : null}
      </div>
      <div className={styles.qty}>
        <span className="num">× {decided ? toServe : item.requestedQuantity}</span>
        {decided && toServe > 0 ? (
          <small className={`num ${done ? styles.served : ''}`}>
            {done ? '✓ Đã lên' : `Đã lên ${item.served}/${toServe}`}
          </small>
        ) : null}
      </div>
    </li>
  );
}
