/**
 * GHI CHÚ ĐỌC MÃ — src/models/endpoint.ts
 * Vai trò: Hình dạng mô tả endpoint legacy/UI: method, đường dẫn, quyền và thông tin điều phối.
 * Luồng: Được import dưới dạng type → TypeScript kiểm tra dữ liệu khi biên dịch → không tự tạo bảng hay thực thi SQL.
 * Điểm đọc: Endpoint, HttpMethod, UIEndpoint.
 */
import type { SchemaName } from '../validators/schemas.js';
export interface Endpoint {
  method: 'get' | 'post' | 'put' | 'patch';
  path: string;
  permission: 'public' | 'account' | 'internal' | 'staff' | 'manager' | 'device' | 'agent';
  service: 'management' | 'operations' | 'finance' | 'printing' | 'reports' | 'system';
  action: string;
  schema: SchemaName;
  summary: string;
  detail: string;
}

export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';
export interface UIEndpoint {
  id: string;
  method: string;
  path: string;
  auth: string;
  successStatus: number;
}
