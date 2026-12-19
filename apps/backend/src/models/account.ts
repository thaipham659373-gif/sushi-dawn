/**
 * GHI CHÚ ĐỌC MÃ — src/models/account.ts
 * Vai trò: Tài khoản và vai trò staff/manager sau khi chuẩn hóa tên trường database.
 * Luồng: Được import dưới dạng type → TypeScript kiểm tra dữ liệu khi biên dịch → không tự tạo bảng hay thực thi SQL.
 * Điểm đọc: AccountRole, Account.
 */
import type { Row } from './database.js';

export type AccountRole = 'staff' | 'manager';

/** Database rows after repositories/row-names.ts normalizes Vietnamese identifiers. */
export interface Account extends Row {
  id: string;
  username: string;
  display_name: string;
  role: AccountRole;
  password_hash: string;
}
