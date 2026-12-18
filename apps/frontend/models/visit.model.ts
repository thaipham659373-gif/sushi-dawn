// =============================================================================
// MODEL · Lượt buffet: chi tiết, khách, thời gian, đóng lượt.
// Mỗi hàm ứng với một API backend (mã API ghi ở đầu dòng mô tả). Controller gọi các hàm này,
// không tự ghép đường dẫn. Lệnh ghi (Command) được gửi qua useCommand để giữ Idempotency-Key.
// =============================================================================
import { api, type ApiOptions, type Command } from '@/models/api';
import type { VisitHistory } from '@/models/types/manager';
import type { TimeQuote, VisitDetail } from '@/models/types/staff';

/** QL09 · Lịch sử một lượt (quản lý). */
export const visitHistory = (visitId: string, options?: ApiOptions) =>
  api<VisitHistory>('GET', `/manager/visits/${visitId}`, options);

/** NV12 · Đóng lượt. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const closeVisit = (visitId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/visits/${visitId}/close`,
  body,
});

/** NV04 · Chi tiết lượt: vé, thời gian, phí. */
export const visitDetail = (visitId: string, options?: ApiOptions) =>
  api<VisitDetail>('GET', `/staff/visits/${visitId}`, options);

/** NV05 · Thêm khách đến muộn. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const addGuests = (visitId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/visits/${visitId}/tickets`,
  body,
});

/** NV06 · Ghi khách rời bàn. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const recordDepartures = (visitId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/visits/${visitId}/departures`,
  body,
});

/** NV07 · Sửa ghi nhầm số khách. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const correctGuests = (visitId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/visits/${visitId}/guest-count-corrections`,
  body,
});

/** NV08 · Xem trước phí nâng gói / gia hạn. */
export const quoteTimeChange = (visitId: string, options?: ApiOptions) =>
  api<TimeQuote>('POST', `/staff/visits/${visitId}/time-changes/quote`, options);

/** NV09/NV10 · Nâng gói (upgrades) hoặc gia hạn (extensions). Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const changeTime = (visitId: string, kind: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/visits/${visitId}/${kind}`,
  body,
});
