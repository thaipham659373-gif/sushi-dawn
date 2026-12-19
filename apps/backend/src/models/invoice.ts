/**
 * GHI CHÚ ĐỌC MÃ — src/models/invoice.ts
 * Vai trò: Hóa đơn và trạng thái draft/checkout/paid, phiên bản chốt và số tiền.
 * Luồng: Được import dưới dạng type → TypeScript kiểm tra dữ liệu khi biên dịch → không tự tạo bảng hay thực thi SQL.
 * Điểm đọc: InvoiceStatus, Invoice.
 */
import type { Row } from './database.js';

export type InvoiceStatus = 'draft' | 'checkout' | 'paid';

export interface Invoice extends Row {
  id: string;
  visit_id: string;
  status: InvoiceStatus;
  checkout_revision: number;
  total_due_vnd: string;
}
