'use client';

import { usePayments } from '@/controllers/staff/use-payments';
import { ArrowRight, Check, Info } from 'lucide-react';
import Link from 'next/link';
import { clock } from '@/views/shared/format';
import ui from '@/views/shared/ui.module.css';
import styles from '@/views/staff/payments/payments.module.css';

// Thanh toán: nơi gom việc tiền của ca.
// - Yêu cầu thanh toán (NV29): khách bấm trên web. Đây chỉ là thông báo; Tiếp nhận (NV30) cho biết đã có người
//   xử lý. Vẫn phải xử lý hết đơn/món rồi mới chốt bill ở trang Bill của bàn.
// - Bàn đã chốt bill, chờ thu tiền.
// - Bàn đã thu đủ nhưng khách còn ngồi (chờ đóng lượt).

export function PaymentsScreen() {
  const { busy, tableOf, openRequests, checkout, paid, handle, billHref } = usePayments();
  return (
    <div className={ui.page}>
      <header className={`${ui.head} ${ui.headRow}`}>
        <div>
          <p className={ui.eyebrow}>PHỤC VỤ &amp; VẬN HÀNH</p>
          <h1>Thanh toán</h1>
          <p className={ui.sub}>Xử lý hết đơn/món → chốt bill → in phiếu tạm tính → thu tiền → đóng lượt</p>
        </div>
      </header>
      <p className={ui.note}>
        <Info size={17} aria-hidden="true" />
        Một bill chung cho cả bàn, thu bằng tiền mặt hoặc chuyển khoản (có thể nhiều khoản). Chuyển khoản phải
        kiểm tra tiền đã vào tài khoản quán và lưu ảnh giao dịch; không dùng ảnh khách gửi để xác nhận.
      </p>

      <Section
        title="Yêu cầu thanh toán"
        count={openRequests.length}
        empty="Chưa có bàn nào yêu cầu thanh toán."
      >
        {openRequests.map((r) => {
          const t = tableOf(r.visitId)!;
          const blockers = [
            t.pendingOrders ? `${t.pendingOrders} đơn chờ duyệt` : null,
            t.remainingPortions ? `${t.remainingPortions} phần chưa giao` : null,
          ].filter(Boolean);
          return (
            <li key={r.id} className={styles.row}>
              <span className={styles.code}>{t.code}</span>
              <span>
                <strong>{r.guestName ?? 'Khách'}</strong> gửi lúc{' '}
                <span className="num">{clock(r.requestedAt)}</span>
                <small className={blockers.length ? styles.block : styles.ok}>
                  {blockers.length
                    ? `Chưa chốt được: ${blockers.join(' · ')}`
                    : 'Đơn và món đã xử lý hết, chốt bill được'}
                </small>
              </span>
              <span className={styles.actions}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => void handle(r, t.code)}
                  disabled={!!busy}
                >
                  <Check size={16} aria-hidden="true" />
                  Tiếp nhận
                </button>
                <Link href={billHref(t)} className="btn">
                  Mở bill
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </span>
            </li>
          );
        })}
      </Section>

      <Section
        title="Đã chốt bill · chờ thu tiền"
        count={checkout.length}
        empty="Không có bàn nào đang chờ thu."
      >
        {checkout.map((t) => (
          <li key={t.id} className={styles.row}>
            <span className={styles.code}>{t.code}</span>
            <span>
              {t.remainingGuests} khách · đã khóa gọi món
              <small className={styles.block}>In phiếu tạm tính kèm QR rồi ghi khoản thu</small>
            </span>
            <span className={styles.actions}>
              <Link href={billHref(t)} className="btn">
                Thu tiền
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </span>
          </li>
        ))}
      </Section>

      <Section title="Đã thu đủ · khách còn ngồi" count={paid.length} empty="Không có bàn nào chờ đóng lượt.">
        {paid.map((t) => (
          <li key={t.id} className={styles.row}>
            <span className={styles.code}>{t.code}</span>
            <span>
              {t.remainingGuests} khách còn ngồi
              <small className={styles.ok}>Đóng lượt khi khách rời bàn</small>
            </span>
            <span className={styles.actions}>
              <Link href={billHref(t)} className="btn btn-ghost">
                Đóng lượt
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </span>
          </li>
        ))}
      </Section>
    </div>
  );
}

function Section({
  title,
  count,
  empty,
  children,
}: {
  title: string;
  count: number;
  empty: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`${ui.box} ${styles.section}`}>
      <header>
        <h2>{title}</h2>
        <span className={`${styles.count} num`}>{count}</span>
      </header>
      {count ? <ul className="stagger">{children}</ul> : <p className={ui.boxText}>{empty}</p>}
    </section>
  );
}
