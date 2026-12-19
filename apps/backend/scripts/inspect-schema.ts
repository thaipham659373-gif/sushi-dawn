/**
 * GHI CHÚ ĐỌC MÃ — scripts/inspect-schema.ts
 * Vai trò: Xem bảng và lịch sử migration của database hiện tại.
 * Luồng: Kết nối từng database → đọc information_schema và api_migrations → in danh sách bảng/checksum → đóng kết nối.
 */
import { connectDatabases } from '../src/repositories/database.js';
const db = connectDatabases();
try {
  for (const [name, c] of Object.entries(db)) {
    const tables = (
      await c.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema='buffet' AND table_type='BASE TABLE' ORDER BY table_name",
      )
    ).rows;
    const has = (await c.query("SELECT to_regclass('public.api_migrations') AS ledger")).rows[0]
      ?.ledger;
    const history = has
      ? (await c.query('SELECT name,sha256 FROM public.api_migrations ORDER BY name')).rows
      : [];
    console.log(
      JSON.stringify({
        database: name,
        tables: tables.map((t) => t.table_name),
        migrations: history,
      }),
    );
  }
} finally {
  await Promise.all(Object.values(db).map((c) => c.close()));
}
