/**
 * GHI CHÚ ĐỌC MÃ — src/models/database.ts
 * Vai trò: Hợp đồng Connection, Database và bộ ba Databases; Row mô tả dòng dữ liệu linh hoạt.
 * Luồng: Được import dưới dạng type → TypeScript kiểm tra dữ liệu khi biên dịch → không tự tạo bảng hay thực thi SQL.
 * Điểm đọc: Row, Connection, Database, Databases.
 */
export type Row = Record<string, any>;
export interface Connection {
  query(sql: string, values?: any[]): Promise<{ rows: Row[]; rowCount?: number | null }>;
}
export interface Database extends Connection {
  transaction<T>(fn: (c: Connection) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
export interface Databases {
  management: Database;
  operations: Database;
  finance: Database;
}
