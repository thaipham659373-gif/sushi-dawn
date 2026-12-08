'use client';

import { Eye, Printer } from 'lucide-react';
import { useState } from 'react';
import { api, errorText } from '@/lib/api';
import { vnd } from '@/lib/format';
import type { PaperPreview } from '@/lib/staff-types';
import { groupLines } from '@/lib/bill';
import { useStaff } from '../../../StaffProvider';
import ui from '@/components/noi-bo/ui.module.css';
import { useCommand } from '../../../use-command';
import styles from './bill.module.css';

// Xem trước phiếu giấy đúng phiên bản bill (NV34) và tạo việc in (NV35).
// - Đã chốt: phiếu tạm tính "chưa thu đủ" kèm QR chuyển khoản đúng số còn thiếu + mã bill.
//   Đã nhận một phần thì in "phiếu thu bù" cho phần còn thiếu.
// - Đã thu đủ: bill đã thanh toán, không có QR.
// In phiếu không ghi nhận tiền; máy in hiện là giả lập nên phiếu nằm ở Hàng đợi in.

export function PaperPreviewBox({
  invoiceId,
  revision,
  documentType,
  canPrint,
  hasPayments,
}: {
  invoiceId: string;
  revision: number;
  documentType: 'provisional' | 'paid_receipt';
  canPrint: boolean;
  hasPayments: boolean;
}) {
  const { notify } = useStaff();
  const { run, busy } = useCommand();
  const [preview, setPreview] = useState<PaperPreview | null>(null);
  const [error, setError] = useState('');

  const show = async () => {
    try {
      setPreview(
        await api<PaperPreview>(
          'GET',
          `/staff/invoices/${invoiceId}/paper-preview?checkoutRevision=${revision}&documentType=${documentType}`,
        ),
      );
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  };

  const print = async () => {
    const type = hasPayments ? 'topup' : 'provisional';
    const ok = await run('print', 'POST', `/staff/invoices/${invoiceId}/print-jobs`, {
      documentType: type,
      expectedCheckoutRevision: revision,
    });
    if (ok) notify(type === 'topup' ? 'Đã tạo việc in phiếu thu bù.' : 'Đã tạo việc in phiếu tạm tính.');
  };

  const doc = preview?.document;
  return (
    <section className={`${ui.box} ${styles.paperBox}`}>
      <div className={styles.paperHead}>
        <div>
          <h2>
            {documentType === 'paid_receipt'
              ? 'Bill đã thanh toán'
              : hasPayments
                ? 'Phiếu thu bù'
                : 'Phiếu tạm tính'}
          </h2>
          <p className={ui.boxText}>
            {documentType === 'paid_receipt'
              ? 'Bill in sau khi thu đủ đã tự vào hàng đợi in.'
              : 'In phiếu kèm QR đúng số còn thiếu rồi mang ra bàn. In phiếu không có nghĩa đã nhận tiền.'}
          </p>
        </div>
        <div className={styles.buttons}>
          <button type="button" className="btn btn-ghost" onClick={() => void show()}>
            <Eye size={17} aria-hidden="true" />
            Xem trước
          </button>
          {canPrint ? (
            <button type="button" className="btn" onClick={() => void print()} disabled={!!busy}>
              <Printer size={17} aria-hidden="true" />
              {hasPayments ? 'In phiếu thu bù' : 'In phiếu tạm tính'}
            </button>
          ) : null}
        </div>
      </div>
      {error ? <p className={ui.error}>{error}</p> : null}
      {doc ? (
        <div className={styles.paper} aria-label="Xem trước phiếu giấy">
          <p className={styles.paperShop}>SUSHI DAWN · SUSHI BUFFET</p>
          <p className={styles.paperLabel}>{doc.label}</p>
          <p className={styles.paperMeta}>
            Mã bill {doc.invoiceCode}
            <br />
            {doc.guestInfo?.name
              ? `Khách: ${doc.guestInfo.name}${doc.guestInfo.phoneNumber ? ' · ' + doc.guestInfo.phoneNumber : ''}`
              : `Số khách: ${doc.guestInfo?.count ?? '—'}`}
          </p>
          <ul>
            {groupLines(doc.items).map((l) => (
              <li key={l.label}>
                <span>
                  {l.label} × {l.count}
                </span>
                <span className="num">{vnd(l.total)}</span>
              </li>
            ))}
          </ul>
          <p className={styles.paperRow}>
            <span>Tổng</span>
            <strong className="num">{vnd(preview.amounts.totalVnd)}</strong>
          </p>
          {documentType !== 'paid_receipt' ? (
            <p className={styles.paperRow}>
              <span>Còn cần thu</span>
              <strong className="num">{vnd(preview.amounts.remainingVnd)}</strong>
            </p>
          ) : null}
          {preview.qr?.imageUrl ? (
            // Ảnh QR do VietQR tạo theo tài khoản quán, số còn thiếu và mã bill.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className={styles.qr}
              src={preview.qr.imageUrl}
              alt={`QR chuyển khoản ${vnd(preview.qr.amountVnd)}`}
            />
          ) : documentType !== 'paid_receipt' ? (
            <p className={styles.paperNote}>
              Không có QR: quản lý chưa cấu hình tài khoản nhận tiền (VietQR).
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
