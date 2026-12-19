'use client';

import { useBill, useConfirmSheet } from '@/controllers/guest/use-bill';
import type { BillLine } from '@/models/types/guest';
import { METHOD_LABEL } from '@/views/shared/bill-format';
import { clock, vnd } from '@/views/shared/format';
import styles from '@/views/guest/bill/bill.module.css';

// Màn "Hóa đơn" (thiết kế: khach-hoa-don.dc.html).
// - KH08 GET /guest/current/bill: bill chung của bàn. Chưa chốt (status 'draft') là tạm tính;
//   nhân viên chốt xong (status 'checkout') thì có thêm các khoản đã trả và số còn thiếu.
// - KH09 GET /guest/current/payment-request: null khi bàn chưa yêu cầu thanh toán.
// - KH10 POST /guest/current/payment-requests {}: báo nhân viên chốt bill; nhiều máy bấm vẫn chỉ 1 yêu cầu.
// - Trả đủ tiền là lượt đóng, GuestProvider tự chuyển sang màn "Đã kết thúc".
// Web khách KHÔNG hiện QR chuyển khoản (QR in trên phiếu nhân viên mang ra).
// Kiểu dữ liệu để ngay trong file này vì chỉ màn này dùng.

/** Gộp các dòng giống nhau: "Vé 1 (adult)", "Vé 2 (adult)" → "Vé người lớn × 2". */
function groupLines(lines: BillLine[]) {
  const groups = new Map<string, { label: string; count: number; amount: number }>();
  for (const line of lines) {
    let label = line.description;
    if (line.itemKind === 'package') {
      const age = /\((adult|child)\)/.exec(line.description)?.[1];
      label = age === 'child' ? 'Vé trẻ em' : age === 'adult' ? 'Vé người lớn' : 'Vé buffet';
    } else if (line.itemKind === 'upgrade') label = 'Nâng gói';
    else if (line.itemKind === 'extension') label = 'Gia hạn giờ';
    else if (line.itemKind === 'holiday_discount') label = 'Ưu đãi ngày lễ (miễn 1 vé)';
    const group = groups.get(label) ?? { label, count: 0, amount: 0 };
    group.count += 1;
    group.amount += Number(line.amountVnd);
    groups.set(label, group);
  }
  return [...groups.values()];
}

export function BillScreen() {
  const { session, bill, request, loadError, asking, setAsking, sending, sendError, load, sendRequest } =
    useBill();
  // Tải lần đầu, khi lượt đổi (SSE: yêu cầu thanh toán, gia hạn...), mỗi 10 giây và khi quay lại tab.
  if (loadError && !bill)
    return (
      <div className={styles.page}>
        <div className={styles.empty}>
          <p>{loadError}</p>
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>
            Tải lại
          </button>
        </div>
      </div>
    );
  if (!bill)
    return (
      <div className={styles.page} aria-busy="true">
        <div className={`${styles.card} ${styles.skeleton}`} />
      </div>
    );

  const closed = bill.status !== 'draft';
  const total = Number(closed ? bill.totalDueVnd : bill.total) || 0;
  const payments = bill.payments ?? [];
  const paid = payments.reduce((sum, p) => sum + Number(p.appliedAmountVnd), 0);
  const remaining = closed ? Number(bill.remainingVnd ?? total - paid) : total;
  const overpaid = Number(bill.overpaymentPendingVnd ?? 0);
  const requested = !!request || session.requestedPayment;

  return (
    <div className={styles.page}>
      <header className={`${styles.head} fade-up d1`}>
        <h1>Hóa đơn {session.table.label.toLowerCase()}</h1>
        <span className={`${styles.badge} ${closed ? styles.badgeClosed : styles.badgeDraft}`}>
          {closed ? 'Đã chốt bill' : 'Tạm tính'}
        </span>
      </header>

      <section className={`${styles.card} fade-up d2`}>
        <ul className={styles.lines}>
          {groupLines(bill.items).map((line) => (
            <li key={line.label}>
              <span>
                {line.label}
                {line.count > 1 ? <span className={`${styles.count} num`}> × {line.count}</span> : null}
              </span>
              <span className="num">{vnd(line.amount)}</span>
            </li>
          ))}
        </ul>
        <div className={styles.total}>
          <span>{closed ? 'Tổng cần trả' : 'Tạm tính'}</span>
          <strong className="num">{vnd(total)}</strong>
        </div>
        {!closed ? (
          <p className={styles.muted}>
            Đây là tạm tính. Số tiền có thể đổi nếu bàn gia hạn hoặc nhân viên sửa số khách.
          </p>
        ) : null}
      </section>

      {requested && !closed ? (
        <section className={`${styles.info} fade-up d3`} role="status">
          <IconBell />
          <div>
            <strong>Đã báo nhân viên{request ? ` lúc ${clock(request.requestedAt)}` : ''}</strong>
            <span>Nhân viên sẽ chốt bill và mang phiếu ra bàn.</span>
          </div>
        </section>
      ) : null}

      {closed ? (
        <section className={`${styles.card} fade-up d3`}>
          <h2>Bàn trả bằng cách nào cũng được</h2>
          <ul className={styles.ways}>
            <li>Tiền mặt</li>
            <li>Chuyển khoản</li>
            <li>Kết hợp cả hai</li>
          </ul>
          <p className={styles.muted}>
            Mã QR chuyển khoản in trên phiếu nhân viên mang ra. Trả một phần tiền mặt, phần còn lại chuyển
            khoản cũng được.
          </p>

          {payments.length ? (
            <>
              <div className={styles.paidRow}>
                <span>Đã trả</span>
                <strong className="num">
                  {vnd(paid)} / {vnd(total)}
                </strong>
              </div>
              <div className={styles.progress} aria-hidden="true">
                <span style={{ width: `${Math.min(100, total ? (paid / total) * 100 : 0)}%` }} />
              </div>
              <ul className={styles.payments}>
                {payments.map((payment) => (
                  <li key={payment.id}>
                    <span>
                      {METHOD_LABEL[payment.method] ?? payment.method}
                      <small className="num"> · {clock(payment.actualReceivedAt)}</small>
                      {Number(payment.cashChangeVnd) > 0 ? (
                        <small className="num"> · thối {vnd(payment.cashChangeVnd)}</small>
                      ) : null}
                    </span>
                    <span className="num">{vnd(payment.appliedAmountVnd)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          {remaining > 0 ? (
            <div className={styles.remaining}>
              <div>
                <span>Còn thiếu</span>
                <strong className="num">{vnd(remaining)}</strong>
              </div>
              <p>
                {payments.length
                  ? `Nhân viên mang phiếu QR ${vnd(remaining)} ra bàn để chuyển khoản. Trả tiếp bằng tiền mặt cũng được. `
                  : ''}
                Đủ tiền là bàn tự kết thúc.
              </p>
            </div>
          ) : null}
          {overpaid > 0 ? (
            <p className={styles.info}>Bàn đã trả dư {vnd(overpaid)}, nhân viên sẽ hoàn lại cho bạn.</p>
          ) : null}
        </section>
      ) : null}

      <p className={`${styles.privacy} fade-up d4`}>
        Mọi máy trong bàn cùng thấy hóa đơn này. Số điện thoại của từng người không hiện ở đây.
      </p>

      {!closed && !requested ? (
        <div className={styles.footer}>
          <button type="button" className="btn btn-block" onClick={() => setAsking(true)}>
            Yêu cầu thanh toán
          </button>
        </div>
      ) : null}

      {asking ? (
        <ConfirmSheet
          total={total}
          sending={sending}
          error={sendError}
          onSend={sendRequest}
          onClose={() => !sending && setAsking(false)}
        />
      ) : null}
    </div>
  );
}

function ConfirmSheet({
  total,
  sending,
  error,
  onSend,
  onClose,
}: {
  total: number;
  sending: boolean;
  error: string;
  onSend: () => void;
  onClose: () => void;
}) {
  const { panel } = useConfirmSheet({ total, sending, error, onSend, onClose });
  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        ref={panel}
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="yeu-cau-tieu-de"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="yeu-cau-tieu-de">Gửi yêu cầu thanh toán?</h2>
        <p>
          Nhân viên sẽ chốt bill <strong className="num">{vnd(total)}</strong> và mang phiếu ra bàn. Cả bàn
          đều thấy yêu cầu này. Gửi xong, bàn tạm dừng gọi thêm món.
        </p>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <button type="button" className="btn btn-block" onClick={onSend} disabled={sending}>
          {sending ? 'Đang gửi…' : 'Gửi yêu cầu'}
        </button>
        <button type="button" className="btn btn-ghost btn-block" onClick={onClose} disabled={sending}>
          Để sau
        </button>
      </div>
    </div>
  );
}

const IconBell = () => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M6 17h12l-2-3V9a4 4 0 0 0-8 0v5zM10 21h4" />
  </svg>
);
