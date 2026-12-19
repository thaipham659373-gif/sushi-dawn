// =============================================================================
// ROUTES · Ghép mọi đường dẫn dưới /api/v1
// -----------------------------------------------------------------------------
//   /openapi.json, /ui-openapi.json  tài liệu API (docs.controller)
//   ui.routes.ts                      API giao diện mới (cookie + CSRF), mỗi mã API một controller
//   legacy.routes.ts                  API cũ (Bearer token)
// Thứ tự phải giữ: API giao diện trước, API cũ sau (một số đường dẫn trùng nhau, cookie hoặc
// header X-API-Contract: ui-v1 quyết định bên nào xử lý).
// =============================================================================
import express from 'express';
import * as DocsController from '../controllers/docs.controller.js';
import { guestWriteLimit } from '../middlewares/guest-rate-limit.js';
import type { Databases } from '../models/db.js';
import { legacyRoutes } from './legacy.routes.js';
import { uiRoutes } from './ui.routes.js';

export function apiRoutes(db: Databases) {
  const router = express.Router();
  // Bộ đếm lượt ghi của máy khách dùng chung cho cả hai loại API.
  const checkGuestWrite = guestWriteLimit();
  router.get('/openapi.json', DocsController.legacyDocs);
  router.get('/ui-openapi.json', DocsController.uiDocs);
  router.use(uiRoutes(db, checkGuestWrite));
  router.use(legacyRoutes(db, checkGuestWrite));
  return router;
}
