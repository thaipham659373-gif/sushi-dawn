/**
 * GHI CHÚ ĐỌC MÃ — src/app.ts
 * Vai trò: Lắp ghép ứng dụng Express để server và bộ test dùng chung.
 * Luồng: Nhận các kết nối database → cài middleware HTTP → gắn /api/v1 → xử lý 404 và lỗi → trả ứng dụng.
 * Điểm đọc: createApp.
 */
import express from 'express';
import { errorHandler } from './middlewares/error.js';
import { configureHttp } from './middlewares/http.js';
import type { Databases } from './models/database.js';
import { apiRouter } from './routes/index.js';
import { ApiError } from './utils/errors.js';
export function createApp(db: Databases) {
  const app = express();
  configureHttp(app);
  app.use('/api/v1', apiRouter(db));
  app.use((_req, _res, next) => next(new ApiError(404, 'NOT_FOUND', 'Endpoint không tồn tại')));
  app.use(errorHandler);
  return app;
}
