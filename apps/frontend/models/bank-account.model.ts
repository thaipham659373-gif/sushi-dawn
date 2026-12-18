// =============================================================================
// MODEL · Tài khoản nhận chuyển khoản.
// Mỗi hàm ứng với một API backend (mã API ghi ở đầu dòng mô tả). Controller gọi các hàm này,
// không tự ghép đường dẫn. Lệnh ghi (Command) được gửi qua useCommand để giữ Idempotency-Key.
// =============================================================================
import { api, type ApiOptions } from '@/models/api';
import type { BankConfig } from '@/models/types/manager';

/** QL25 · Tài khoản nhận chuyển khoản hiện hành. */
export const bankAccount = (options?: ApiOptions) => api<BankConfig>('GET', `/manager/bank-account`, options);

/** QL26 · Lưu tài khoản nhận chuyển khoản. */
export const saveBankAccount = (options?: ApiOptions) =>
  api<BankConfig>('PUT', `/manager/bank-account`, options);
