/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/media.repository.ts
 * Vai trò: Các câu SQL phục vụ khóa ảnh và phiên bản món.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: findMonAnForPublicMenuImage, findMonAnForUpdateForUpdateMenuImage, updateMonAnForUpdateMenuImage.
 */
import type { Connection } from '../models/database.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function findMonAnForPublicMenuImage(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT khoa_luu_tru_anh FROM buffet.mon_an WHERE ma_id=$1 AND dang_hoat_dong',
    values,
  );
}

export function findMonAnForUpdateForUpdateMenuImage(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(connection, 'SELECT * FROM buffet.mon_an WHERE ma_id=$1 FOR UPDATE', values);
}

export function updateMonAnForUpdateMenuImage(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'UPDATE buffet.mon_an SET khoa_luu_tru_anh=$2,phien_ban_noi_dung=phien_ban_noi_dung+1,cap_nhat_luc=clock_timestamp(),nguoi_cap_nhat_id=$3 WHERE ma_id=$1 RETURNING *',
    values,
  );
}
