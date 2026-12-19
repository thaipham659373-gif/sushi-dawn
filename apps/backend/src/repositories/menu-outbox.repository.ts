/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/menu-outbox.repository.ts
 * Vai trò: Các câu SQL phục vụ hàng đợi thay đổi còn/hết món.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: listHangDoiCapNhatMonForUpdateForDispatchMenuOutbox, updateMonAnForDispatchMenuOutbox, updateHangDoiCapNhatMonForDispatchMenuOutbox.
 */
import type { Connection } from '../models/database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function listHangDoiCapNhatMonForUpdateForDispatchMenuOutbox(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    'SELECT * FROM buffet.hang_doi_cap_nhat_mon WHERE NOT da_chuyen ORDER BY tao_luc,ma_id FOR UPDATE SKIP LOCKED LIMIT 50',
    values,
  );
}

export function updateMonAnForDispatchMenuOutbox(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.mon_an SET con_mon=$2,nguoi_cap_nhat_id=$3,cap_nhat_luc=clock_timestamp(),cap_nhat_con_mon_luc=$4 WHERE ma_id=$1 AND cap_nhat_con_mon_luc<=$4',
    values,
  );
}

export function updateHangDoiCapNhatMonForDispatchMenuOutbox(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    'UPDATE buffet.hang_doi_cap_nhat_mon SET da_chuyen=true WHERE ma_id=$1',
    values,
  );
}
