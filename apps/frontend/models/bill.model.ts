// =============================================================================
// MODEL · Bill & thu tiền: tạm tính, chốt, thu, hoàn, phiếu giấy.
// Mỗi hàm ứng với một API backend (mã API ghi ở đầu dòng mô tả). Controller gọi các hàm này,
// không tự ghép đường dẫn. Lệnh ghi (Command) được gửi qua useCommand để giữ Idempotency-Key.
// =============================================================================
import { api, type ApiOptions, type Command } from '@/models/api';
import type { Bill } from '@/models/types/guest';
import type { InvoiceDetail, InvoiceSummary, Page } from '@/models/types/manager';
import type { PaperPreview, StaffInvoice } from '@/models/types/staff';

/** KH08 · Hóa đơn tạm tính / đã chốt của bàn. */
export const guestBill = (options?: ApiOptions) => api<Bill>('GET', `/guest/current/bill`, options);

/** QL08 · Chi tiết bill (quản lý). */
export const invoiceDetail = (invoiceId: string, options?: ApiOptions) =>
  api<InvoiceDetail>('GET', `/manager/invoices/${invoiceId}`, options);

/** NV31 · Bill, các khoản đã thu, số còn thiếu. */
export const staffInvoice = (visitId: string, options?: ApiOptions) =>
  api<StaffInvoice>('GET', `/staff/visits/${visitId}/invoice`, options);

/** NV32 · Chốt bill. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const checkout = (visitId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/visits/${visitId}/checkout`,
  body,
});

/** NV36 · Ghi khoản thu. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const recordPayment = (invoiceId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/invoices/${invoiceId}/payments`,
  body,
});

/** NV37 · Xác nhận thu đủ. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const confirmPayment = (invoiceId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/invoices/${invoiceId}/payment-confirmations`,
  body,
});

/** NV33 · Hủy chốt bill. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const cancelCheckout = (invoiceId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/invoices/${invoiceId}/checkout-cancellations`,
  body,
});

/** NV38 · Sửa khoản thu. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const correctPayment = (paymentId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/payments/${paymentId}/corrections`,
  body,
});

/** NV39 · Hoàn tiền. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const refund = (paymentId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/payments/${paymentId}/refunds`,
  body,
});

/** NV34 · Xem trước phiếu giấy. */
export const paperPreview = (
  invoiceId: string,
  revision: string | number,
  documentType: string,
  options?: ApiOptions,
) =>
  api<PaperPreview>(
    'GET',
    `/staff/invoices/${invoiceId}/paper-preview?checkoutRevision=${revision}&documentType=${documentType}`,
    options,
  );

/** NV35 · In phiếu tạm tính / bill. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const printPaper = (invoiceId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/invoices/${invoiceId}/print-jobs`,
  body,
});

/** Bộ lọc danh sách bill: theo khoảng ngày kinh doanh, hoặc theo mã bill; thêm trạng thái, trang tiếp theo. */
export type InvoiceFilter = {
  fromBusinessDate?: string;
  toBusinessDate?: string;
  invoiceCode?: string;
  status?: string;
  cursor?: string | null;
};

/** QL07 · Danh sách bill cho quản lý (mỗi trang 100 dòng). */
export function invoices(filter: InvoiceFilter, options?: ApiOptions) {
  const q = new URLSearchParams({ limit: '100' });
  if (filter.fromBusinessDate) q.set('fromBusinessDate', filter.fromBusinessDate);
  if (filter.toBusinessDate) q.set('toBusinessDate', filter.toBusinessDate);
  if (filter.invoiceCode) q.set('invoiceCode', filter.invoiceCode);
  if (filter.status) q.set('status', filter.status);
  if (filter.cursor) q.set('cursor', filter.cursor);
  return api<Page<InvoiceSummary>>('GET', '/manager/invoices?' + q.toString(), options);
}

/** QL10 · Link mở ảnh chứng từ (ảnh chuyển khoản / hoàn tiền) — dùng trực tiếp trong <img src> / <a href>. */
export const attachmentUrl = (attachmentId: string) => `/api/v1/manager/attachments/${attachmentId}/content`;
