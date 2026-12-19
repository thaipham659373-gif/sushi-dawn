/**
 * GHI CHÚ ĐỌC MÃ — scripts/live-smoke.ts
 * Vai trò: Kiểm tra nhẹ API bằng database đã cấu hình.
 * Luồng: Tạo Express trên cổng tạm → kiểm tra kết nối và gọi các GET được liệt kê → lưu kết quả → đóng server/database.
 */
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { connectDatabases } from '../src/repositories/database.js';
import { createApp } from '../src/app.js';
const db = connectDatabases();
const server = createApp(db).listen(0, '127.0.0.1');
await once(server, 'listening');
const base = 'http://127.0.0.1:' + (server.address() as any).port;
const results: any[] = [];
try {
  for (const [name, c] of Object.entries(db)) {
    const r = (await c.query('SELECT current_database() AS database,current_user AS account'))
      .rows[0]!;
    results.push({ check: 'database', connection: name, status: 'passed', ...r });
  }
  for (const path of [
    '/api/v1/health/live',
    '/api/v1/public/restaurant',
    '/api/v1/ui-openapi.json',
  ]) {
    const r = await fetch(base + path);
    if (r.status !== 200) throw new Error(`GET ${path}: ${r.status}`);
    await r.json();
    results.push({ check: 'http', method: 'GET', path, status: 'passed', httpStatus: r.status });
  }
  const table = (
    await db.operations.query(
      "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='buffet' AND table_name=ANY($1::text[])",
      [['yeu_cau_ho_tro', 'doi_chieu_ket_qua_in', 'doi_chieu_giay', 'hang_doi_cap_nhat_mon']],
    )
  ).rows[0]!;
  if (table.n !== 4) throw new Error('Missing UI support tables');
  results.push({ check: 'ui-support-tables', status: 'passed', count: table.n });
  await writeFile(
    new URL('../docs/live-connection.json', import.meta.url),
    JSON.stringify(
      { checkedAt: new Date().toISOString(), allConnected: true, readOnly: true, results },
      null,
      2,
    ),
  );
  console.log(JSON.stringify(results));
} finally {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await Promise.all(Object.values(db).map((c) => c.close()));
}
