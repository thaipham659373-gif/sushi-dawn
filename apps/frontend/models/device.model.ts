// =============================================================================
// MODEL · Máy khách (điện thoại quét QR): vào bàn, phiên hiện tại, sửa / thu hồi máy.
// Mỗi hàm ứng với một API backend (mã API ghi ở đầu dòng mô tả). Controller gọi các hàm này,
// không tự ghép đường dẫn. Lệnh ghi (Command) được gửi qua useCommand để giữ Idempotency-Key.
// =============================================================================
import { api, type ApiOptions, type Command } from '@/models/api';
import type { GuestSession } from '@/models/types/guest';
import type { DeviceSession } from '@/models/types/staff';

/** KH02 · Phiên máy khách: bàn, lượt, quyền gọi món, csrfToken. */
export const currentSession = (options?: ApiOptions) => api<GuestSession>('GET', `/guest/current`, options);

/** KH01 · Vào bàn: gửi tên + SĐT + mã Turnstile. */
export const activate = (options?: ApiOptions) => api<unknown>('POST', `/guest/activations`, options);

/** NV13 · Các máy khách của lượt. */
export const devicesOfVisit = (visitId: string, options?: ApiOptions) =>
  api<{ devices: DeviceSession[] }>('GET', `/staff/visits/${visitId}/devices`, options);

/** NV49 · Sửa tên / SĐT của máy khách. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const updateDevice = (deviceId: string, body?: unknown): Command => ({
  method: 'PATCH',
  path: `/staff/device-sessions/${deviceId}`,
  body,
});

/** NV16 · Thu hồi máy khách. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const revokeDevice = (deviceId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/device-sessions/${deviceId}/revocations`,
  body,
});
