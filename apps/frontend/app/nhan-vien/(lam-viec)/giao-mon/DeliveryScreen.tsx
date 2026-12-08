'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { clock } from '@/lib/format';
import type { Page, StaffOrder, StaffOrderItem } from '@/lib/staff-types';
import { remainingOf } from '@/lib/staff-types';
import { orderHref, tableOf } from '../don/order-utils';
import { useStaff } from '../StaffProvider';
import ui from '@/components/noi-bo/ui.module.css';
import { useCommand } from '../use-command';
import styles from './delivery.module.css';

// Giao món: mọi đơn đang phục vụ (NV17 status=approved), đơn cũ nhất trước. Mỗi món còn phần
// chưa giao có nút ghi giao nhanh (NV24). Muốn loại phần hay sửa lượng giao thì vào chi tiết đơn.

export function DeliveryScreen() {
  const { tables, version } = useStaff();
  const { run, busy, notify } = useCommand();
  const [orders, setOrders] = useState<StaffOrder[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const page = await api<Page<StaffOrder>>(
        'GET',
        '/staff/orders?status=approved&sort=receivedAt%20asc&limit=100',
      );
      setOrders(page.items);
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, version]);
  useEffect(() => {
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const deliver = async (item: StaffOrderItem, quantity: number, code: string | null) => {
    const ok = await run('deliver:' + item.id, 'POST', `/staff/order-items/${item.id}/deliveries`, {
      quantity,
    });
    if (!ok) return;
    notify(`${code ? code + ' · ' : ''}Đã ghi giao ${quantity} phần ${item.dishNameSnapshot}.`);
    await load();
  };

  const open = (orders ?? []).filter((o) => o.items.some((i) => remainingOf(i) > 0));
  const total = open.reduce((n, o) => n + o.items.reduce((m, i) => m + remainingOf(i), 0), 0);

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
