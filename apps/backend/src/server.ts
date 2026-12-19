/**
 * GHI CHÚ ĐỌC MÃ — src/server.ts
 * Vai trò: Điểm khởi động backend.
 * Luồng: Kiểm tra môi trường → mở ba database → tạo Express và nghe HTTP → chạy outbox mỗi 3 giây → đóng kết nối khi dừng.
 */
import { createApp } from './app.js';
import { env, validateRuntimeConfig } from './config/env.js';
import { connectDatabases } from './repositories/database.js';
import { dispatchOutbox } from './services/printing.js';
import { dispatchMenuOutbox } from './services/menu-outbox.js';
validateRuntimeConfig();
const db = connectDatabases(),
  app = createApp(db);
const server = app.listen(env.port, env.host, () =>
  console.log(`Sushi Dawn API: http://${env.host}:${env.port}/api/v1`),
);
let busy = false;
const worker = setInterval(async () => {
  if (busy) return;
  busy = true;
  try {
    await dispatchOutbox(db);
    await dispatchMenuOutbox(db);
  } catch (e) {
    console.error('Print outbox delivery failed:', (e as Error).message);
  } finally {
    busy = false;
  }
}, 3000);
worker.unref();
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    clearInterval(worker);
    server.close(async () => {
      await Promise.all(Object.values(db).map((c) => c.close()));
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  });
