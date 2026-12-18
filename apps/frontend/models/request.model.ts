// =============================================================================
// MODEL · Yêu cầu từ bàn: gọi nhân viên, yêu cầu thanh toán.
// Mỗi hàm ứng với một API backend (mã API ghi ở đầu dòng mô tả). Controller gọi các hàm này,
// không tự ghép đường dẫn. Lệnh ghi (Command) được gửi qua useCommand để giữ Idempotency-Key.
// =============================================================================
import { api, type ApiOptions, type Command } from '@/models/api';
import type { PaymentRequest as GuestPaymentRequest } from '@/models/types/guest';
import type { AssistanceRequest, Page, PaymentRequest as StaffPaymentRequest } from '@/models/types/staff';

/** KH09 · Yêu cầu thanh toán của bàn (null nếu chưa). */
export const myPaymentRequest = (options?: ApiOptions) =>
  api<GuestPaymentRequest>('GET', `/guest/current/payment-request`, options);

/** KH10 · Khách yêu cầu thanh toán. */
export const requestPayment = (options?: ApiOptions) =>
  api<unknown>('POST', `/guest/current/payment-requests`, options);

/** KH12 · Khách gọi nhân viên. */
export const callStaff = (options?: ApiOptions) =>
  api<unknown>('POST', `/guest/current/assistance-requests`, options);

/** NV26 · Gọi nhân viên đang chờ. */
export const pendingAssistance = (filter: string, options?: ApiOptions) =>
  api<Page<AssistanceRequest>>(
    'GET',
    `/staff/assistance-requests?status=pending&limit=100${filter}`,
    options,
  );

/** NV26 · Gọi nhân viên đã tiếp nhận. */
export const acceptedAssistance = (filter: string, options?: ApiOptions) =>
  api<Page<AssistanceRequest>>(
    'GET',
    `/staff/assistance-requests?status=accepted&limit=100${filter}`,
    options,
  );

/** NV27/NV28 · Tiếp nhận (acceptance) / xong (completion). */
export const answerAssistance = (requestId: string, action: string, options?: ApiOptions) =>
  api<unknown>('POST', `/staff/assistance-requests/${requestId}/${action}`, options);

/** NV29 · Yêu cầu thanh toán đang mở. */
export const openPaymentRequests = (options?: ApiOptions) =>
  api<Page<StaffPaymentRequest>>('GET', `/staff/payment-requests?status=open&limit=100`, options);

/** NV30 · Tiếp nhận yêu cầu thanh toán. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const handlePaymentRequest = (requestId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/payment-requests/${requestId}/handling`,
  body,
});
