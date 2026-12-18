// =============================================================================
// MODEL · Gói & chính sách giá.
// Mỗi hàm ứng với một API backend (mã API ghi ở đầu dòng mô tả). Controller gọi các hàm này,
// không tự ghép đường dẫn. Lệnh ghi (Command) được gửi qua useCommand để giữ Idempotency-Key.
// =============================================================================
import { api, type ApiOptions, type Command } from '@/models/api';
import type { Page, Policy, PolicyDetail } from '@/models/types/manager';
import type { PublicRestaurant } from '@/models/types/staff';

/** QL20 · Các phiên bản chính sách. */
export const policies = (options?: ApiOptions) =>
  api<Page<Policy>>('GET', `/manager/policies?limit=100`, options);

/** QL21 · Chi tiết một phiên bản. */
export const policyDetail = (policyId: string, options?: ApiOptions) =>
  api<PolicyDetail>('GET', `/manager/policies/${policyId}`, options);

/** QL22 · Tạo bản nháp. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const createPolicy = (body?: unknown): Command => ({
  method: 'POST',
  path: `/manager/policies`,
  body,
});

/** QL23 · Sửa bản nháp. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const updatePolicy = (policyId: string, body?: unknown): Command => ({
  method: 'PATCH',
  path: `/manager/policies/${policyId}`,
  body,
});

/** QL24 · Công bố. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const publishPolicy = (policyId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/manager/policies/${policyId}/publish`,
  body,
});

/** CC01 · Thông tin quán và giá gói công khai. */
export const publicRestaurant = (options?: ApiOptions) =>
  api<PublicRestaurant>('GET', `/public/restaurant`, options);
