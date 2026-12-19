/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/visit-chat.repository.ts
 * Vai trò: Các câu SQL phục vụ dữ liệu phiên/lượt/tài khoản để kiểm tra quyền chat.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: findPhienThietBiForVisitChat, findHoaDonForVisitChat, findTaiKhoanForVisitChat.
 */
import type { Connection } from '../models/database.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function findPhienThietBiForVisitChat(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id,ten_khach,so_dien_thoai FROM buffet.phien_thiet_bi WHERE ma_id=$1 AND luot_buffet_id=$2 AND thu_hoi_luc IS NULL',
    values,
  );
}

export function findHoaDonForVisitChat(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT ma_id FROM buffet.hoa_don WHERE luot_buffet_id=$1 AND trang_thai='paid'",
    values,
  );
}

export function findTaiKhoanForVisitChat(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT ten_hien_thi FROM buffet.tai_khoan WHERE ma_id=$1', values);
}
