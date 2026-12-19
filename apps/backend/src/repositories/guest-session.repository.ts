/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/guest-session.repository.ts
 * Vai trò: Các câu SQL phục vụ bàn, lượt đang mở và phiên thiết bị khách.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: findBanAnForActivateGuest, findLuotBuffetForUpdateForActivateGuest, findPhienThietBiForActivateGuest, insertPhienThietBiForActivateGuest.
 */
import type { Connection } from '../models/database.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function findBanAnForActivateGuest(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT ma_id FROM buffet.ban_an WHERE ma=$1 AND dang_hoat_dong', values);
}

export function findLuotBuffetForUpdateForActivateGuest(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    "SELECT ma_id FROM buffet.luot_buffet WHERE ban_an_id=$1 AND trang_thai='open' FOR UPDATE",
    values,
  );
}

export function findPhienThietBiForActivateGuest(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id, luot_buffet_id FROM buffet.phien_thiet_bi WHERE ma_bam_token=$1 AND luot_buffet_id=$2 AND thu_hoi_luc IS NULL AND ten_khach IS NOT NULL AND so_dien_thoai IS NOT NULL',
    values,
  );
}

export function insertPhienThietBiForActivateGuest(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'INSERT INTO buffet.phien_thiet_bi(luot_buffet_id,ma_bam_token,ten_khach,so_dien_thoai) VALUES($1,$2,$3,$4) RETURNING ma_id,luot_buffet_id',
    values,
  );
}
