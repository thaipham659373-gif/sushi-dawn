// =============================================================================
// MODEL · Chat giữa bàn và quầy.
// Mỗi hàm ứng với một API backend (mã API ghi ở đầu dòng mô tả). Controller gọi các hàm này,
// không tự ghép đường dẫn. Lệnh ghi (Command) được gửi qua useCommand để giữ Idempotency-Key.
// =============================================================================
import { api, type ApiOptions } from '@/models/api';
import type { Chat as GuestChat } from '@/models/types/guest';
import type { Chat as StaffChat } from '@/models/types/staff';

/** KH14 · Tin nhắn của bàn. */
export const guestChat = (options?: ApiOptions) => api<GuestChat>('GET', `/guest/current/chat`, options);

/** KH15 · Khách gửi tin. */
export const sendGuestMessage = (options?: ApiOptions) =>
  api<unknown>('POST', `/guest/current/chat`, options);

/** NV47 · Tin nhắn của một lượt. */
export const visitChat = (visitId: string, options?: ApiOptions) =>
  api<StaffChat>('GET', `/staff/visits/${visitId}/chat`, options);

/** NV48 · Nhân viên gửi tin. */
export const sendStaffMessage = (visitId: string, options?: ApiOptions) =>
  api<unknown>('POST', `/staff/visits/${visitId}/chat`, options);
