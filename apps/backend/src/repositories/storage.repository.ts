/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/storage.repository.ts
 * Vai trò: Các câu SQL phục vụ metadata chứng từ.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: insertEvidence.
 */
import type { Connection } from '../models/database.js';
import { columnNames } from './row-names.js';
export function insertEvidence(
  connection: Connection,
  owner: 'payment_id' | 'refund_id',
  values: unknown[],
) {
  return connection.query(
    `INSERT INTO buffet.tep_chung_tu(${columnNames[owner]},khoa_luu_tru_rieng,loai_tap_tin,kich_thuoc_byte,ma_bam_sha256,nguoi_tai_len_id) VALUES($1,$2,$3,$4,$5,$6)`,
    values,
  );
}
