/**
 * GHI CHÚ ĐỌC MÃ — src/controllers/media.controller.ts
 * Vai trò: Trả ảnh món được phép xem công khai.
 * Luồng: Kiểm tra dishId → gọi service lấy ảnh món đang hoạt động → đặt cache header theo phiên bản → gửi WebP.
 * Điểm đọc: menuImageController.
 */
import type { RequestHandler } from 'express';
import type { Databases } from '../models/database.js';
import { publicMenuImage } from '../services/media.js';
import { menuImageVersion } from '../services/ui-common.js';
import { uid } from '../validators/ui.js';
export function menuImageController(db: Databases): RequestHandler {
  return async (req, res) => {
    const { dish, bytes } = await publicMenuImage(db, uid.parse(req.params.dishId));
    res
      .set({
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Cache-Control':
          req.query.v === menuImageVersion(dish.image_storage_key)
            ? 'public, max-age=31536000, immutable'
            : 'no-cache',
      })
      .type('image/webp')
      .send(bytes);
  };
}
