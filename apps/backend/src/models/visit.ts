/**
 * GHI CHÚ ĐỌC MÃ — src/models/visit.ts
 * Vai trò: Lượt ăn tại bàn và trạng thái open/closed.
 * Luồng: Được import dưới dạng type → TypeScript kiểm tra dữ liệu khi biên dịch → không tự tạo bảng hay thực thi SQL.
 * Điểm đọc: VisitStatus, Visit.
 */
import type { Row } from './database.js';

export type VisitStatus = 'open' | 'closed';

export interface Visit extends Row {
  id: string;
  table_id: string;
  status: VisitStatus;
}
