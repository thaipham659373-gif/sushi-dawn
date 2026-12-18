// =============================================================================
// MODEL · Tài khoản nhân viên.
// Mỗi hàm ứng với một API backend (mã API ghi ở đầu dòng mô tả). Controller gọi các hàm này,
// không tự ghép đường dẫn. Lệnh ghi (Command) được gửi qua useCommand để giữ Idempotency-Key.
// =============================================================================
import { api, type ApiOptions, type Command } from '@/models/api';
import type { Employee, Page } from '@/models/types/manager';

/** QL28 · Tạo tài khoản nhân viên. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const createEmployee = (body?: unknown): Command => ({
  method: 'POST',
  path: `/manager/employees`,
  body,
});

/** QL29 · Sửa tên / khóa / mở. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const updateEmployee = (accountId: string, body?: unknown): Command => ({
  method: 'PATCH',
  path: `/manager/employees/${accountId}`,
  body,
});

/** QL30 · Đặt lại mật khẩu. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const resetCredentials = (accountId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/manager/employees/${accountId}/reset-credentials`,
  body,
});

/** Bộ lọc danh sách nhân viên: đang dùng / bị khóa, tìm theo tên đăng nhập, trang tiếp theo. */
export type EmployeeFilter = { active?: boolean; search?: string; cursor?: string | null };

/** QL27 · Danh sách nhân viên theo bộ lọc (mỗi trang 100 dòng). */
export function employees(filter: EmployeeFilter = {}, options?: ApiOptions) {
  const q = new URLSearchParams({ limit: '100' });
  if (filter.active !== undefined) q.set('active', String(filter.active));
  if (filter.search) q.set('search', filter.search);
  if (filter.cursor) q.set('cursor', filter.cursor);
  return api<Page<Employee>>('GET', '/manager/employees?' + q.toString(), options);
}
