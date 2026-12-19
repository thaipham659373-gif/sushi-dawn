// =============================================================================
// TIỆN ÍCH · Chuyển ảnh tải lên (JPG / PNG / WebP...) sang WebP
// -----------------------------------------------------------------------------
// Ảnh món thu về tối đa 400x400 cho nhẹ; bỏ metadata của ảnh gốc.
// =============================================================================
import sharp from 'sharp';
import { check } from './errors.js';

export async function toWebp(buffer: Buffer, dish = false) {
  try {
    const pipeline = sharp(buffer, { limitInputPixels: 16_000_000, failOn: 'error' }).rotate();
    if (dish) pipeline.resize(400, 400, { fit: 'inside', withoutEnlargement: true });
    return await pipeline.webp({ quality: dish ? 80 : 85 }).toBuffer();
  } catch {
    check(false, 'Tệp không phải ảnh hợp lệ hoặc ảnh quá lớn', 415);
  }
}
