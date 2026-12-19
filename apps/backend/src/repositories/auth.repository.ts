/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/auth.repository.ts
 * Vai trò: Các câu SQL phục vụ phiên khách, phiên tài khoản và print agent.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: findPhienThietBiForAuthenticate, updatePhienThietBiForAuthenticate, findTacNhanInForAuthenticate, findPhienDangNhapForAuthenticate.
 */
import type { Connection } from '../models/database.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function findPhienThietBiForAuthenticate(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    `SELECT d.* FROM buffet.phien_thiet_bi d JOIN buffet.luot_buffet v ON v.ma_id=d.luot_buffet_id WHERE d.ma_bam_token=$1 AND d.thu_hoi_luc IS NULL AND v.trang_thai='open'`,
    values,
  );
}

export function updatePhienThietBiForAuthenticate(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "UPDATE buffet.phien_thiet_bi SET truy_cap_gan_nhat_luc=clock_timestamp() WHERE ma_id=$1 AND thu_hoi_luc IS NULL AND (truy_cap_gan_nhat_luc IS NULL OR truy_cap_gan_nhat_luc <= now()-interval '1 minute')",
    values,
  );
}

export function findTacNhanInForAuthenticate(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id FROM buffet.tac_nhan_in WHERE ma_bam_token=$1 AND dang_hoat_dong AND thu_hoi_luc IS NULL',
    values,
  );
}

export function findPhienDangNhapForAuthenticate(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    `SELECT a.ma_id,a.vai_tro,s.ma_id AS session_id FROM buffet.phien_dang_nhap s JOIN buffet.tai_khoan a ON a.ma_id=s.tai_khoan_id WHERE s.ma_bam_token=$1 AND s.thu_hoi_luc IS NULL AND s.het_han_luc>now() AND a.dang_hoat_dong`,
    values,
  );
}
