/**
 * GHI CHÚ ĐỌC MÃ — src/routes/ui-v1.ts
 * Vai trò: Đăng ký URL của API giao diện.
 * Luồng: Gắn route ảnh món → đọc catalog UI → chuyển tham số URL → nhận diện đường dẫn trùng legacy → gắn uiController.
 * Điểm đọc: uiRouter.
 */
import { Router } from 'express';
import catalog from '../config/ui-catalog.json' with { type: 'json' };
import { menuImageController } from '../controllers/media.controller.js';
import { uiController } from '../controllers/ui.controller.js';
import type { GuestWriteLimit } from '../middlewares/guest-rate-limit.js';
import type { Databases } from '../models/database.js';
import type { HttpMethod } from '../models/endpoint.js';
import { endpoints as legacy } from './catalog.js';
export function uiRouter(db: Databases, checkGuestWrite: GuestWriteLimit) {
  const router = Router();
  router.get('/public/menu-images/:dishId', menuImageController(db));
  for (const endpoint of catalog.endpoints) {
    const method = endpoint.method.toLowerCase() as HttpMethod;
    const path = endpoint.path.replace('/api/v1', '').replace(/\{([^}]+)\}/g, ':$1');
    const collides = legacy.some(
      (e) =>
        e.method === method && e.path.replace(/:[^/]+/g, ':id') === path.replace(/:[^/]+/g, ':id'),
    );
    router[method](path, uiController(db, endpoint, method, collides, checkGuestWrite));
  }
  return router;
}
