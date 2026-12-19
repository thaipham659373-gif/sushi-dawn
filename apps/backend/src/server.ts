// =============================================================================
// KHỞI ĐỘNG · Điểm chạy backend
// -----------------------------------------------------------------------------
// Luồng: kiểm tra cấu hình -> mở 3 CSDL -> tạo ứng dụng Express (app.ts) và nghe HTTP
// -> cứ 3 giây chuyển hàng đợi in / thực đơn (outbox) -> đóng kết nối khi dừng.
// =============================================================================
import { createApp } from './app.js';
import { env, validateRuntimeConfig } from './config/env.js';
import { connectDatabases } from './models/db.js';
import { dispatchMenuOutbox } from './models/menu.model.js';
import { dispatchOutbox } from './models/print.model.js';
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
