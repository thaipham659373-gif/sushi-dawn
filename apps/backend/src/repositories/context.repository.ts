/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/context.repository.ts
 * Vai trò: Các câu SQL phục vụ biên nhận API, khóa lượt và điều kiện bill.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: lockDatabaseForReceipt, findBienNhanApiForReceipt, insertBienNhanApiForReceipt, findLuotBuffetForUpdateForLockVisit, findYeuCauThanhToanForPaymentRequested (và các hàm bên dưới).
 */
import type { Connection } from '../models/database.js';
import type { Visit } from '../models/visit.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function lockDatabaseForReceipt(connection: Connection, values: unknown[] = []) {
  return connection.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', values);
}

export function findBienNhanApiForReceipt(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.bien_nhan_api WHERE pham_vi=$1', values);
}

export function insertBienNhanApiForReceipt(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'INSERT INTO buffet.bien_nhan_api(pham_vi,ma_bam_yeu_cau,phan_hoi_json) VALUES($1,$2,$3)',
    values,
  );
}

export function findLuotBuffetForUpdateForLockVisit(
  connection: Connection,
  values: unknown[] = [],
) {
  return one<Visit>(
    connection,
    'SELECT * FROM buffet.luot_buffet WHERE ma_id=$1 FOR UPDATE',
    values,
  );
}

export function findYeuCauThanhToanForPaymentRequested(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    'SELECT * FROM buffet.yeu_cau_thanh_toan WHERE luot_buffet_id=$1 LIMIT 1',
    values,
  );
}

export function findHoaDonForAssertMutable(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT trang_thai FROM buffet.hoa_don WHERE luot_buffet_id=$1', values);
}
