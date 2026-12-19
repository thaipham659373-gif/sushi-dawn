/**
 * GHI CHÚ ĐỌC MÃ — src/models/order.ts
 * Vai trò: Đơn món và trạng thái pending/approved/completed/rejected/cancelled.
 * Luồng: Được import dưới dạng type → TypeScript kiểm tra dữ liệu khi biên dịch → không tự tạo bảng hay thực thi SQL.
 * Điểm đọc: OrderStatus, Order.
 */
import type { Row } from './database.js';

export type OrderStatus = 'pending' | 'approved' | 'completed' | 'rejected' | 'cancelled';

export interface Order extends Row {
  id: string;
  visit_id: string;
  status: OrderStatus;
}
