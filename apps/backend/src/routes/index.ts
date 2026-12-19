/**
 * GHI CHÚ ĐỌC MÃ — src/routes/index.ts
 * Vai trò: Ghép các nhóm route dưới /api/v1.
 * Luồng: Tạo bộ giới hạn ghi chung → gắn route tài liệu → gắn UI trước → gắn legacy sau → trả Router.
 * Điểm đọc: apiRouter.
 */
import { Router } from 'express';
import { legacyDocs, uiDocs } from '../controllers/docs.controller.js';
import { guestWriteLimit } from '../middlewares/guest-rate-limit.js';
import type { Databases } from '../models/database.js';
import { legacyRouter } from './legacy.js';
import { uiRouter } from './ui-v1.js';
export function apiRouter(db: Databases) {
  const router = Router();
  const checkGuestWrite = guestWriteLimit();
  router.get('/openapi.json', legacyDocs);
  router.get('/ui-openapi.json', uiDocs);
  // UI must precede legacy: colliding routes select the contract using headers/cookies.
  router.use(uiRouter(db, checkGuestWrite));
  router.use(legacyRouter(db, checkGuestWrite));
  return router;
}
