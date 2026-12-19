/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/ui-common.repository.ts
 * Vai trò: Các câu SQL phục vụ phiên bản hóa đơn và biên nhận lệnh UI.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: findHoaDonForUpdateForInvoiceRevision, findBienNhanApiForCommandResult.
 */
import type { Connection } from '../models/database.js';
import type { Invoice } from '../models/invoice.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function findHoaDonForUpdateForInvoiceRevision(
  connection: Connection,
  values: unknown[] = [],
) {
  return one<Invoice>(connection, 'SELECT * FROM buffet.hoa_don WHERE ma_id=$1 FOR UPDATE', values);
}

export function findBienNhanApiForCommandResult(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT phan_hoi_json FROM buffet.bien_nhan_api WHERE pham_vi=$1', values);
}
