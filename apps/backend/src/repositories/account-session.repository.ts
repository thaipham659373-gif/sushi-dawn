/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/account-session.repository.ts
 * Vai trò: Các câu SQL phục vụ vai trò tài khoản và thời hạn phiên đăng nhập.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: findTaiKhoanForLoginAccount, findPhienDangNhapForAccountSession.
 */
import type { Connection } from '../models/database.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function findTaiKhoanForLoginAccount(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT vai_tro FROM buffet.tai_khoan WHERE ten_dang_nhap=$1', values);
}

export function findPhienDangNhapForAccountSession(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT het_han_luc FROM buffet.phien_dang_nhap WHERE ma_id=$1', values);
}
