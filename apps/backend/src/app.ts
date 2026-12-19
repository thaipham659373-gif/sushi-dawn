// =============================================================================
// Dựng ứng dụng Express theo mô hình MVC
// -----------------------------------------------------------------------------
//   middlewares/  bảo vệ HTTP, xác thực, CSRF, giới hạn tốc độ, nhận tệp, bắt lỗi
//   routes/       đường dẫn API -> controller
//   controllers/  nhận yêu cầu, gọi model, chọn view để trả kết quả
//   models/       truy vấn CSDL + quy tắc nghiệp vụ (bàn, lượt, đơn, bill...)
//   views/        trình bày phản hồi: JSON, luồng sự kiện, tệp, lỗi
// Luồng: configureHttp -> /api/v1 (routes) -> 404 -> errorHandler.
// server.ts và bộ test dùng chung hàm createApp này.
// =============================================================================
import express from 'express';
import { errorHandler } from './middlewares/error.js';
import { configureHttp } from './middlewares/http.js';
import type { Databases } from './models/db.js';
import { apiRoutes } from './routes/index.js';
import { ApiError } from './utils/errors.js';

export function createApp(db: Databases) {
  const app = express();
  configureHttp(app);
  app.use('/api/v1', apiRoutes(db));
  app.use((_req, _res, next) => next(new ApiError(404, 'NOT_FOUND', 'Endpoint không tồn tại')));
  app.use(errorHandler);
  return app;
}
