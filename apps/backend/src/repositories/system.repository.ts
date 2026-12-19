/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/system.repository.ts
 * Vai trò: Các câu SQL phục vụ readiness và chứng từ.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: listDatabaseForReadiness, findTepChungTuForAttachment.
 */
import type { Connection } from '../models/database.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function listDatabaseForReadiness(connection: Connection, values: unknown[] = []) {
  return connection.query('SELECT 1', values);
}

export function findTepChungTuForAttachment(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.tep_chung_tu WHERE ma_id=$1', values);
}
