import { connectDatabases } from '../src/repositories/database.js';
const db = connectDatabases();
let failed = false;
try {
  for (const [name, c] of Object.entries(db)) {
    try {
      const r = await c.query(
        "SELECT current_database() AS database,current_user AS account,to_regclass('buffet.tai_khoan') AS management_table,to_regclass('buffet.luot_buffet') AS operations_table,to_regclass('buffet.hoa_don') AS finance_table",
      );
      console.log(JSON.stringify({ connection: name, status: 'connected', ...r.rows[0] }));
    } catch (e: any) {
      failed = true;
      console.error(
        JSON.stringify({
          connection: name,
          status: 'failed',
          code: e.code ?? 'CONNECTION_ERROR',
          message: /password|SASL/i.test(e.message)
            ? 'Cần mật khẩu PostgreSQL hợp lệ trong PGPASSWORD hoặc URL .env'
            : e.message.replace(/postgresql:\/\/[^\s]+/g, '[redacted]'),
        }),
      );
    }
  }
} finally {
  await Promise.all(Object.values(db).map((c) => c.close()));
}
if (failed) process.exitCode = 1;
