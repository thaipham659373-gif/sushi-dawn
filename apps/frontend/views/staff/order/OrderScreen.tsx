'use client';

import { useOrder } from '@/controllers/staff/use-order';
import { ORDER_STATUS, tableOf } from '@/models/staff/order-utils';
import type { StaffOrderDetail } from '@/models/types/staff';
import { clock } from '@/views/shared/format';
import ui from '@/views/shared/ui.module.css';
import { ApproveForm } from '@/views/staff/order/ApproveForm';
import { ServePanel } from '@/views/staff/order/ServePanel';
import styles from '@/views/staff/order/order.module.css';
import { ArrowLeft, Info } from 'lucide-react';
import Link from 'next/link';

// Chi tiết một đơn (NV18), đổi theo trạng thái:
// - Chờ duyệt → S17/S18/S19: duyệt đủ, duyệt một phần (loại phần có lý do), từ chối toàn bộ, hủy theo yêu cầu khách.
// - Đang phục vụ / hoàn tất → S20–S23: ghi giao từng lần, loại phần chưa giao, sửa lượng giao nhập nhầm.
// - Đã từ chối / đã hủy → chỉ xem, có lý do.
// Tự tải lại khi danh sách bàn đổi (SSE) và mỗi 15 giây.

export function OrderScreen({ orderId }: { orderId: string }) {
  const { tables, detail, error, load } = useOrder({ orderId });
  const back = (
    <Link href="/nhan-vien/don" className={ui.back}>
      <ArrowLeft size={16} aria-hidden="true" />
      Đơn gọi món
    </Link>
  );
  if (!detail)
    return (
      <div className={ui.page}>
        {back}
        {error ? (
          <p className={ui.error} role="alert">
            {error}
          </p>
        ) : (
          <p className={styles.loading}>Đang tải đơn…</p>
        )}
      </div>
    );

  const { order } = detail;
  const code = tableOf(order.visitId, tables);
  const status = ORDER_STATUS[order.status];
  const title =
    order.status === 'pending'
      ? 'Duyệt đơn'
      : order.status === 'approved' || order.status === 'completed'
        ? 'Phục vụ đơn'
        : order.status === 'rejected'
          ? 'Đơn đã từ chối'
          : 'Đơn đã hủy';

  return (
    <div className={ui.page}>
      {back}
      <header className={`${ui.head} ${ui.headRow}`}>
        <div>
          <p className={ui.eyebrow}>PHỤC VỤ &amp; VẬN HÀNH</p>
          <h1>
            {title}
            {code ? ` · ${code}` : ''}
          </h1>
          <p className={ui.sub}>
            {code ? `Bàn ${code} · ` : ''}Nhận <span className="num">{clock(order.receivedAt)}</span>
            {order.guestName ? ` · ${order.guestName} gọi` : ''}
            {order.decidedAt ? (
              <>
                {' · Quyết định '}
                <span className="num">{clock(order.decidedAt)}</span>
              </>
            ) : null}
          </p>
        </div>
        <span className={`${ui.chip} ${ui[status.tone]}`}>
          <i aria-hidden="true" />
          {status.text}
        </span>
      </header>

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}

      {order.note ? (
        <p className={ui.note}>
          <Info size={17} aria-hidden="true" />
          Ghi chú chung: {order.note}
        </p>
      ) : null}

      {order.status === 'pending' ? (
        <ApproveForm key={order.id} detail={detail} onDone={load} />
      ) : order.status === 'approved' || order.status === 'completed' ? (
        <ServePanel detail={detail} onDone={load} />
      ) : (
        <ClosedOrder detail={detail} />
      )}
    </div>
  );
}

function ClosedOrder({ detail }: { detail: StaffOrderDetail }) {
  const { order, items, exclusions } = detail;
  const reasons = [...new Set(exclusions.map((e) => e.reason))];
  return (
    <section className={ui.box}>
      <h2>{order.status === 'rejected' ? 'Không phục vụ đơn này' : 'Đơn đã hủy trước khi duyệt'}</h2>
      <p className={ui.boxText}>
        Lý do: {order.status === 'cancelled' ? (order.cancellationReason ?? '—') : reasons.join(' · ') || '—'}
        {order.cancelledAt ? (
          <>
            {' · Lúc '}
            <span className="num">{clock(order.cancelledAt)}</span>
          </>
        ) : null}
      </p>
      <ul className={styles.plain}>
        {items.map((item) => (
          <li key={item.id}>
            <span>
              {item.dishNameSnapshot} · {item.portionSpecSnapshot}
            </span>
            <span className="num">{item.requestedQuantity} phần</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
