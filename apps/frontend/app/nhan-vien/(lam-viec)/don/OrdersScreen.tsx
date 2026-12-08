'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { clock } from '@/lib/format';
import type { Page, StaffOrder, StaffOrderStatus } from '@/lib/staff-types';
import { useStaff } from '../StaffProvider';
import ui from '@/components/noi-bo/ui.module.css';
import { ORDER_STATUS, orderHref, orderSize, tableOf } from './order-utils';
import styles from './orders.module.css';

// S16 · Đơn gọi món (NV17). Mỗi lần khách gửi là một đơn riêng. Bốn nhóm: Chờ duyệt, Đang phục vụ,
// Hoàn tất, Từ chối / hủy. Lọc theo bàn đang mở (?ban=B03). Tự tải lại khi danh sách bàn đổi (SSE)
// và mỗi 15 giây.

type Tab = 'pending' | 'approved' | 'completed' | 'closed';
const TABS: { value: Tab; label: string }[] = [
  { value: 'pending', label: 'Chờ duyệt' },
  { value: 'approved', label: 'Đang phục vụ' },
  { value: 'completed', label: 'Hoàn tất' },
  { value: 'closed', label: 'Từ chối / hủy' },
];

export function OrdersScreen({ initialTable }: { initialTable: string | null }) {
  const router = useRouter();
  const { tables, version } = useStaff();
  const [tab, setTab] = useState<Tab>('pending');
  const [tableCode, setTableCode] = useState<string>(initialTable ?? '');
  const [orders, setOrders] = useState<StaffOrder[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState('');

  const openTables = tables.filter((t) => t.visitId);
  const visitId = tableCode ? (tables.find((t) => t.code === tableCode)?.visitId ?? null) : null;
  const pendingCount = tables.reduce((n, t) => n + t.pendingOrders, 0);

  const query = useCallback(
    (status: StaffOrderStatus, more?: string) => {
      const sort = status === 'pending' || status === 'approved' ? 'receivedAt asc' : 'receivedAt desc';
      const params = new URLSearchParams({ status, sort, limit: '50' });
      if (visitId) params.set('visitId', visitId);
      if (more) params.set('cursor', more);
      return api<Page<StaffOrder>>('GET', `/staff/orders?${params}`);
    },
    [visitId],
  );

  const load = useCallback(async () => {
    if (tableCode && !visitId) {
      setOrders([]);
      return;
    }
    try {
      if (tab === 'closed') {
        const [rejected, cancelled] = await Promise.all([query('rejected'), query('cancelled')]);
        setOrders(
          [...rejected.items, ...cancelled.items].sort(
            (a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt),
          ),
        );
        setCursor(null);
      } else {
        const page = await query(tab);
        setOrders(page.items);
        setCursor(page.nextCursor);
      }
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [tab, tableCode, visitId, query]);

  useEffect(() => {
    setOrders(null);
  }, [tab, tableCode]);
  useEffect(() => {
    void load();
  }, [load, version]);
  useEffect(() => {
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const more = async () => {
    if (!cursor || tab === 'closed') return;
    try {
      const page = await query(tab, cursor);
      setOrders((list) => [...(list ?? []), ...page.items]);
      setCursor(page.nextCursor);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const pickTable = (code: string) => {
    setTableCode(code);
    router.replace(code ? `/nhan-vien/don?ban=${encodeURIComponent(code)}` : '/nhan-vien/don', {
      scroll: false,
    });
  };

  return (
    <div className={ui.page}>
      <header className={`${ui.head} ${ui.headRow}`}>
        <div>
          <p className={ui.eyebrow}>PHỤC VỤ &amp; VẬN HÀNH</p>
          <h1>Đơn gọi món</h1>
          <p className={ui.sub}>Mỗi lần khách gửi là một đơn riêng · Duyệt với bếp trước khi in phiếu</p>
        </div>
        {pendingCount ? (
          <span className={`${ui.chip} ${ui.amber}`}>
            <i aria-hidden="true" />
            {pendingCount} đơn chờ duyệt
          </span>
        ) : null}
      </header>

      <div className={styles.toolbar}>
        <div className={ui.tabs} role="group" aria-label="Nhóm đơn">
          {TABS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={tab === value}
              className={tab === value ? ui.tabOn : ui.tab}
              onClick={() => setTab(value)}
            >
              {label}
              {value === 'pending' && pendingCount ? <span className="num">{pendingCount}</span> : null}
            </button>
          ))}
        </div>
        <label className={styles.filter}>
          <span>Bàn</span>
          <select value={tableCode} onChange={(e) => pickTable(e.target.value)}>
            <option value="">Tất cả bàn</option>
            {openTables.map((t) => (
              <option key={t.id} value={t.code}>
                {t.code}
              </option>
            ))}
            {tableCode && !openTables.some((t) => t.code === tableCode) ? (
              <option value={tableCode}>{tableCode} (không có lượt mở)</option>
            ) : null}
          </select>
        </label>
      </div>

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}

      <section className={`${styles.list} stagger`} aria-busy={orders === null}>
        <div className={styles.headRow} aria-hidden="true">
          <span>Bàn</span>
          <span>Nhận lúc</span>
          <span>Người gọi</span>
          <span>Món / phần</span>
          <span>Ghi chú</span>
          <span>Trạng thái</span>
          <span />
        </div>
        {orders === null ? (
          <p className={styles.empty}>Đang tải đơn…</p>
        ) : orders.length === 0 ? (
          <p className={styles.empty}>
            {tab === 'pending'
              ? 'Không có đơn chờ duyệt.'
              : tab === 'approved'
                ? 'Không có đơn đang phục vụ.'
                : 'Chưa có đơn nào trong nhóm này.'}
          </p>
        ) : (
          orders.map((order) => (
            <OrderRow key={order.id} order={order} code={tableOf(order.visitId, tables)} />
          ))
        )}
      </section>
      {cursor ? (
        <button type="button" className={`btn btn-ghost ${styles.more}`} onClick={() => void more()}>
          Xem thêm đơn
        </button>
      ) : null}
    </div>
  );
}

function OrderRow({ order, code }: { order: StaffOrder; code: string | null }) {
  const status = ORDER_STATUS[order.status];
  const remaining = order.items.reduce(
    (n, i) => n + Math.max(0, i.approvedQuantity - i.served - i.excludedAfter),
    0,
  );
  const action =
    order.status === 'pending' ? 'Duyệt đơn' : order.status === 'approved' ? 'Giao món' : 'Xem đơn';
  return (
    <Link href={orderHref(order)} className={styles.row}>
      <span className={styles.code} data-label="Bàn">
        {code ?? '—'}
      </span>
      <span className="num" data-label="Nhận lúc">
        {clock(order.receivedAt)}
      </span>
      <span data-label="Người gọi">
        {order.guestName ?? (order.recordOrigin === 'paper' ? 'Phiếu giấy' : '—')}
      </span>
      <span data-label="Món / phần">
        {orderSize(order.items)}
        {order.status === 'approved' && remaining ? <small> · còn {remaining} phần cần giao</small> : null}
      </span>
      <span className={styles.note} data-label="Ghi chú" data-empty={order.note ? undefined : true}>
        {order.note || '—'}
      </span>
      <span data-label="Trạng thái">
        <span className={`${ui.chip} ${ui[status.tone]}`}>
          <i aria-hidden="true" />
          {status.text}
        </span>
      </span>
      <span className={order.status === 'pending' ? styles.actionHot : styles.action}>
        {action}
        <ArrowRight size={16} aria-hidden="true" />
      </span>
    </Link>
  );
}
