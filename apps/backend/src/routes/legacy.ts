/**
 * GHI CHÚ ĐỌC MÃ — src/routes/legacy.ts
 * Vai trò: Đăng ký URL của API legacy.
 * Luồng: Duyệt catalog → ghép method và path với legacyController → trả Router cho ứng dụng.
 * Điểm đọc: legacyRouter.
 */
import { Router } from 'express';
import { legacyController } from '../controllers/legacy.controller.js';
import type { GuestWriteLimit } from '../middlewares/guest-rate-limit.js';
import type { Databases } from '../models/database.js';
import { endpoints } from './catalog.js';
export function legacyRouter(db: Databases, checkGuestWrite: GuestWriteLimit) {
  const router = Router();
  for (const endpoint of endpoints)
    router[endpoint.method](endpoint.path, legacyController(db, endpoint, checkGuestWrite));
  return router;
}
