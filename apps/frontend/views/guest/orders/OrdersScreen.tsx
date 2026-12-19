'use client';

import { useOrders } from '@/controllers/guest/use-orders';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { clock } from '@/views/shared/format';
import type { Order, OrderItem, OrderStatus } from '@/models/types/guest';
import { uuid } from '@/models/uuid';
import styles from '@/views/guest/orders/orders.module.css';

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

export function OrdersScreen() {
  const { session, tableCode, orders, loadError, filter, setFilter, load, myId, visible, mineCount, cancel } =
    useOrders();
  // Tải lần đầu, mỗi 10 giây, khi quay lại tab, và mỗi khi SSE báo lượt đổi.
  return (
    <div className={styles.page}>
      <header className={`${styles.head} fade-up d1`}>
        <h1>Đơn đã gọi</h1>
        <p>
          {session.table.label} · {orders ? `${orders.length} đơn` : 'đang tải…'}
        </p>
      </header>

      <div className={`${styles.chips} fade-up d2`} role="group" aria-label="Lọc đơn">
        <button
          type="button"
          className={styles.chip}
          aria-pressed={filter === 'all'}
          onClick={() => setFilter('all')}
        >
          Cả bàn
        </button>
        <button
          type="button"
          className={styles.chip}
          aria-pressed={filter === 'mine'}
          onClick={() => setFilter('mine')}
        >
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
              canCancel={
                order.status === 'pending' && order.creatorSessionId === myId && !session.requestedPayment
              }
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
              <button
                type="button"
                className={styles.ghostSmall}
                onClick={() => setConfirming(false)}
                disabled={busy}
              >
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
