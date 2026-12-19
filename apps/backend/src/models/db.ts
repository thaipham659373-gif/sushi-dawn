// =============================================================================
// MODEL · Kết nối 3 CSDL PostgreSQL (management / operations / finance) và transaction
// -----------------------------------------------------------------------------
// Luồng: tạo pool riêng cho mỗi CSDL -> query (đổi tên cột tiếng Việt sang tên trong code, xem
// row-names.ts) -> transaction chạy BEGIN / COMMIT hoặc ROLLBACK trên cùng một kết nối -> close.
// Chỉ lớp Model dùng file này; Controller / View không truy vấn CSDL.
// =============================================================================
import pg from 'pg';
import '../config/env.js';
import { normalizeRows } from './row-names.js';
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
export function normalizeQueryResult(result: any) {
  const results = Array.isArray(result) ? result : [result];
  return {
    rows: normalizeRows(results.flatMap((r) => r.rows ?? [])),
    rowCount: results.reduce((n, r) => n + (r.rowCount ?? 0), 0),
  };
}
export function postgres(url: string): Database {
  const pool = new pg.Pool({
    connectionString: url,
    max: 10,
    connectionTimeoutMillis: 5000,
    ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
  });
  pool.on('error', (e) => console.error('Database connection error:', e.message));
  return {
    query: async (s, v) => {
      const r = await pool.query(s, v);
      return normalizeQueryResult(r);
    },
    close: () => pool.end(),
    async transaction(fn) {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        await c.query("SET LOCAL lock_timeout='5s'");
        await c.query("SET LOCAL statement_timeout='15s'");
        const result = await fn({
          query: async (s, v) => {
            const r = await c.query(s, v);
            return normalizeQueryResult(r);
          },
        });
        await c.query('COMMIT');
        return result;
      } catch (e) {
        await c.query('ROLLBACK');
        throw e;
      } finally {
        c.release();
      }
    },
  };
}
export function connectDatabases(): Databases {
  const urls = ['MANAGEMENT_DATABASE_URL', 'OPERATIONS_DATABASE_URL', 'FINANCE_DATABASE_URL'].map(
    (k) => {
      const v = process.env[k];
      if (!v) throw new Error(`Missing ${k}`);
      return v;
    },
  );
  if (
    new Set(
      urls.map((u) => {
        const x = new URL(u);
        return x.host + x.pathname;
      }),
    ).size !== 3
  )
    throw new Error('Three distinct databases are required');
  return {
    management: postgres(urls[0]!),
    operations: postgres(urls[1]!),
    finance: postgres(urls[2]!),
  };
}
export async function one(
  c: Connection,
  sql: string,
  values: any[] = [],
): Promise<Row | undefined> {
  return (await c.query(sql, values)).rows[0];
}

/** Kiểm tra cả ba CSDL trả lời được (dùng cho /health/ready). */
export async function pingAll(db: Databases) {
  await Promise.all(Object.values(db).map((c) => c.query('SELECT 1')));
}
