/**
 * GHI CHÚ ĐỌC MÃ — src/services/legacy.ts
 * Vai trò: Chọn service nghiệp vụ cho API legacy.
 * Luồng: Nhận Endpoint và Context → đọc tên service/action → gọi management/operations/finance/printing/reports → trả kết quả.
 * Điểm đọc: execute.
 */
import type { Context } from '../models/context.js';
import type { Endpoint } from '../models/endpoint.js';
import { finance } from './finance.js';
import { management } from './management.js';
import { operations } from './operations.js';
import { printing } from './printing.js';
import { reports } from './reports.js';
export async function execute(e: Endpoint, x: Context) {
  if (e.service === 'management') return management(e.action, x);
  if (e.service === 'operations') return operations(e.action, x);
  if (e.service === 'finance') return finance(e.action, x);
  if (e.service === 'printing') return printing(e.action, x);
  if (e.service === 'reports') return reports(e.action, x);
  throw new Error('System endpoint is handled in legacy.controller.ts');
}
