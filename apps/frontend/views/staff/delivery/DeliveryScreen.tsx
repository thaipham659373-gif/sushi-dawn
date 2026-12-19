'use client';

import { useDelivery } from '@/controllers/staff/use-delivery';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { clock } from '@/views/shared/format';
import { remainingOf } from '@/models/types/staff';
import { orderHref, tableOf } from '@/models/staff/order-utils';
import ui from '@/views/shared/ui.module.css';
import styles from '@/views/staff/delivery/delivery.module.css';

// Giao món: mọi đơn đang phục vụ (NV17 status=approved), đơn cũ nhất trước. Mỗi món còn phần
// chưa giao có nút ghi giao nhanh (NV24). Muốn loại phần hay sửa lượng giao thì vào chi tiết đơn.

export function DeliveryScreen() {
  const { tables, busy, orders, error, deliver, open, total } = useDelivery();
  return (
    <div className={ui.page}>
      <header className={`${ui.head} ${ui.headRow}`}>
        <div>
          <p className={ui.eyebrow}>PHỤC VỤ &amp; VẬN HÀNH</p>
          <h1>Giao món</h1>
          <p className={ui.sub}>Ghi số phần thực giao từng lần · Đơn cũ nhất ở trên</p>
        </div>
        {total ? (
          <span className={`${ui.chip} ${ui.amber}`}>
            <i aria-hidden="true" />
            {total} phần cần giao
          </span>
        ) : null}
      </header>

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}

      {orders === null ? (
        <p className={styles.empty}>Đang tải…</p>
      ) : open.length === 0 ? (
        <p className={styles.empty}>Không còn món cần giao. Đơn mới duyệt sẽ hiện ở đây.</p>
      ) : (
        <div className={`${styles.grid} stagger`}>
          {open.map((order) => {
            const code = tableOf(order.visitId, tables);
            return (
              <article key={order.id} className={styles.card}>
                <header>
                  <span className={styles.code}>{code ?? '—'}</span>
                  <span className={styles.meta}>
                    Nhận <span className="num">{clock(order.receivedAt)}</span>
                    {order.guestName ? ` · ${order.guestName}` : ''}
                  </span>
                  <Link href={orderHref(order)} className={styles.detail}>
                    Chi tiết đơn
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </header>
                {order.note ? <p className={styles.note}>Ghi chú: {order.note}</p> : null}
                <ul>
                  {order.items
                    .filter((i) => remainingOf(i) > 0)
                    .map((item) => {
                      const rest = remainingOf(item);
                      return (
                        <li key={item.id}>
                          <span className={styles.dish}>
                            <strong>{item.dishNameSnapshot}</strong>
                            <small>
                              {item.portionSpecSnapshot} · đã giao {item.served}/
                              {item.approvedQuantity - item.excludedAfter}
                              {item.note ? ` · ${item.note}` : ''}
                            </small>
                          </span>
                          <span className={`${styles.rest} num`}>Còn {rest}</span>
                          <span className={styles.buttons}>
                            {rest > 1 ? (
                              <button
                                type="button"
                                className="btn btn-ghost"
                                onClick={() => void deliver(item, 1, code)}
                                disabled={!!busy}
                              >
                                Giao 1
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="btn"
                              onClick={() => void deliver(item, rest, code)}
                              disabled={!!busy}
                            >
                              Giao {rest > 1 ? `hết ${rest}` : '1'}
                            </button>
                          </span>
                        </li>
                      );
                    })}
                </ul>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
