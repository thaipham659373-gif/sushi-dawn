/**
 * GHI CHÚ ĐỌC MÃ — src/models/context.ts
 * Vai trò: Actor là người/thiết bị thực hiện; Context gom database, body, params, query và key; UIContext bổ sung header.
 * Luồng: Được import dưới dạng type → TypeScript kiểm tra dữ liệu khi biên dịch → không tự tạo bảng hay thực thi SQL.
 * Điểm đọc: Actor, Context, UIContext.
 */
import type { AccountRole } from './account.js';
import type { Databases, Row } from './database.js';
export interface Actor {
  kind: 'account' | 'device' | 'agent';
  id: string;
  role?: AccountRole;
  visitId?: string;
  sessionId?: string;
}
export interface Context {
  db: Databases;
  actor: Actor;
  body: Row;
  params: Record<string, string>;
  query: Row;
  key?: string;
}

export type UIContext = Context & { headers: Record<string, string | undefined> };
