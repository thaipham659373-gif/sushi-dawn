/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/database.ts
 * Vai trò: Adapter kết nối và transaction PostgreSQL.
 * Luồng: Tạo pool riêng cho ba database → query chuẩn hóa kết quả → transaction chạy BEGIN/COMMIT hoặc ROLLBACK trên cùng connection → close đóng pool.
 * Điểm đọc: normalizeQueryResult, postgres, connectDatabases, one.
 */
import pg from 'pg';
import '../config/env.js';
import type { Connection, Database, Databases, Row } from '../models/database.js';
import { normalizeRows } from './row-names.js';
export type { Connection, Database, Databases, Row } from '../models/database.js';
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
export async function one<T extends Row = Row>(
  c: Connection,
  sql: string,
  values: any[] = [],
): Promise<T | undefined> {
  return (await c.query(sql, values)).rows[0] as T | undefined;
}
