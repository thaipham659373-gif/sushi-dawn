'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { clock } from '@/lib/format';
import type { Page, StaffOrder } from '@/lib/staff-types';
import { remainingOf } from '@/lib/staff-types';
import { ORDER_STATUS, orderHref, orderSize } from '../../don/order-utils';
import { useStaff } from '../../StaffProvider';
import ui from '@/components/noi-bo/ui.module.css';
import styles from './table.module.css';

// Các đơn của lượt đang mở (NV17 lọc theo visitId), mới nhất trước. Bấm để duyệt hoặc giao món.

export function TableOrders({ visitId, code }: { visitId: string; code: string }) {
  const { version } = useStaff();
  const [orders, setOrders] = useState<StaffOrder[] | null>(null);

  const load = useCallback(async () => {
    try {
      const page = await api<Page<StaffOrder>>(
        'GET',
        `/staff/orders?visitId=${visitId}&sort=receivedAt%20desc&limit=50`,
      );
      setOrders(page.items);
    } catch {
      /* giữ danh sách cũ */
    }
  }, [visitId]);

  useEffect(() => {
    void load();
  }, [load, version]);

  return (
    <section className={`${ui.box} ${styles.orders}`} aria-labelledby="sd-orders-title">
      <div className={styles.boxHead}>
        <h2 id="sd-orders-title">Đơn của bàn</h2>
        <Link href={`/nhan-vien/don?ban=${encodeURIComponent(code)}`} className={styles.headLink}>
          Mở danh sách đơn
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
      {orders === null ? (
        <p className={ui.boxText}>Đang tải…</p>
      ) : orders.length === 0 ? (
        <p className={ui.boxText}>Bàn chưa gửi đơn nào.</p>
      ) : (
        <ul>
          {orders.map((order) => {
            const status = ORDER_STATUS[order.status];
            const rest = order.items.reduce((n, i) => n + remainingOf(i), 0);
            return (
              <li key={order.id}>
                <Link href={orderHref(order)}>
                  <span className="num">{clock(order.receivedAt)}</span>
                  <span>
                    {orderSize(order.items)}
                    {order.guestName ? ` · ${order.guestName}` : ''}
                    {order.status === 'approved' && rest ? <small> · còn {rest} phần cần giao</small> : null}
                  </span>
                  <span className={`${ui.chip} ${ui[status.tone]}`}>
                    <i aria-hidden="true" />
                    {status.text}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
