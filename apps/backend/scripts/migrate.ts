/**
 * GHI CHÚ ĐỌC MÃ — scripts/migrate.ts
 * Vai trò: Áp dụng các thay đổi schema theo lịch sử.
 * Luồng: Đọc SQL theo thứ tự ở từng database → tính checksum và khóa migration → bỏ qua file đã đúng hoặc chạy transaction → ghi ledger → đóng kết nối.
 * Lưu ý: Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích.
 */
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { connectDatabases } from '../src/repositories/database.js';
const db = connectDatabases();
try {
  for (const [name, database] of Object.entries(db)) {
    await database.query(
      'CREATE TABLE IF NOT EXISTS public.api_migrations(name text PRIMARY KEY,sha256 text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())',
    );
    const folder = fileURLToPath(new URL(`../migrations/${name}/`, import.meta.url));
    for (const file of (await readdir(folder)).filter((f) => f.endsWith('.sql')).sort()) {
      const sql = await readFile(folder + '/' + file, 'utf8'),
        hash = createHash('sha256').update(sql).digest('hex');
      await database.transaction(async (c) => {
        await c.query("SELECT pg_advisory_xact_lock(hashtextextended('api-migrations',0))");
        const old = (
          await c.query('SELECT sha256 FROM public.api_migrations WHERE name=$1', [file])
        ).rows[0];
        if (old) {
          if (old.sha256 !== hash)
            throw new Error(`Migration modified after apply: ${name}/${file}`);
          return;
        }
        await c.query(sql.replace(/^BEGIN;\s*$/gm, '').replace(/^COMMIT;\s*$/gm, ''));
        await c.query('INSERT INTO public.api_migrations(name,sha256) VALUES($1,$2)', [file, hash]);
        console.log(`Applied ${name}/${file}`);
      });
    }
  }
} finally {
  await Promise.all(Object.values(db).map((c) => c.close()));
}
