'use client';

import { useTableOrders } from '@/controllers/staff/use-table-orders';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { clock } from '@/views/shared/format';
import { remainingOf } from '@/models/types/staff';
import { ORDER_STATUS, orderHref, orderSize } from '@/models/staff/order-utils';
import ui from '@/views/shared/ui.module.css';
import styles from '@/views/staff/table/table.module.css';

// Các đơn của lượt đang mở (NV17 lọc theo visitId), mới nhất trước. Bấm để duyệt hoặc giao món.

export function TableOrders({ visitId, code }: { visitId: string; code: string }) {
  const { orders } = useTableOrders({ visitId, code });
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
