/**
 * GHI CHÚ ĐỌC MÃ — scripts/adopt-legacy.ts
 * Vai trò: Ghi nhận database cũ cài thủ công vào lịch sử migration.
 * Luồng: Đọc SQL 001 → đối chiếu schema cũ và ledger → ghi checksum 001 nếu phù hợp → đóng kết nối.
 * Lưu ý: Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích.
 */
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { connectDatabases } from '../src/repositories/database.js';
// For databases installed manually from the ORIGINAL English SQL, without a ledger.
// This records only migration 001; later migrations are still applied by db:migrate.
const db = connectDatabases();
try {
  const verified: { name: string; sql: string; hash: string }[] = [];
  for (const [name, database] of Object.entries(db)) {
    const sql = await readFile(
      new URL(`../migrations/${name}/001_source.sql`, import.meta.url),
      'utf8',
    );
    const ledger = await database.query("SELECT to_regclass('public.api_migrations') AS ledger");
    if (ledger.rows[0]?.ledger) {
      const applied = await database.query('SELECT name FROM public.api_migrations');
      if (applied.rows.length)
        throw new Error(`${name}: already has migration history; use db:migrate`);
    }
    for (const m of sql.matchAll(/CREATE TABLE buffet\.([a-z_]+)\s*\(([\s\S]*?)\);/g)) {
      const expected = [
        ...m[2]!.matchAll(
          /(?:^|,)\s*([a-z_][a-z0-9_]*)\s+(?:uuid|text|boolean|timestamptz|smallint|integer|bigint|jsonb|bytea)\b/gm,
        ),
      ].map((c) => c[1]!);
      const actual = await database.query(
        'SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2',
        ['buffet', m[1]],
      );
      if (
        actual.rows.length !== expected.length ||
        expected.some((c) => !actual.rows.some((r) => r.column_name === c))
      )
        throw new Error(`${name}.${m[1]}: legacy columns do not match; nothing adopted`);
    }
    for (const index of sql.matchAll(/CREATE (?:UNIQUE )?INDEX ([a-z_]+)/g)) {
      const found = await database.query(
        'SELECT indexname FROM pg_indexes WHERE schemaname=$1 AND indexname=$2',
        ['buffet', index[1]],
      );
      if (!found.rows.length) throw new Error(`${name}: missing index ${index[1]}`);
    }
    verified.push({ name, sql, hash: createHash('sha256').update(sql).digest('hex') });
  }
  for (const item of verified) {
    const database = db[item.name as keyof typeof db];
    await database.transaction(async (c) => {
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended('api-migrations',0))");
      await c.query(
        'CREATE TABLE IF NOT EXISTS public.api_migrations(name text PRIMARY KEY,sha256 text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())',
      );
      await c.query('INSERT INTO public.api_migrations(name,sha256) VALUES($1,$2)', [
        '001_source.sql',
        item.hash,
      ]);
    });
    console.log(`Adopted original English baseline for ${item.name}; now run npm run db:migrate`);
  }
} finally {
  await Promise.all(Object.values(db).map((c) => c.close()));
}
