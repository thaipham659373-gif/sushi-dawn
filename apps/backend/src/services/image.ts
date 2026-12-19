/**
 * GHI CHÚ ĐỌC MÃ — src/services/image.ts
 * Vai trò: Kiểm tra và chuẩn hóa nội dung ảnh.
 * Luồng: Nhận Buffer → Sharp giải mã và giới hạn pixel → xoay ảnh, thu kích thước nếu là ảnh món → xuất WebP hoặc báo lỗi.
 * Điểm đọc: image.
 */
import sharp from 'sharp';
import { check } from '../utils/errors.js';
export async function image(buffer: Buffer, dish = false) {
  try {
    const pipeline = sharp(buffer, { limitInputPixels: 16_000_000, failOn: 'error' }).rotate();
    if (dish) pipeline.resize(400, 400, { fit: 'inside', withoutEnlargement: true });
    return await pipeline.webp({ quality: dish ? 80 : 85 }).toBuffer();
  } catch {
    check(false, 'Tệp không phải ảnh hợp lệ hoặc ảnh quá lớn', 415);
  }
}
