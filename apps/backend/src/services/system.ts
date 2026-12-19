/**
 * GHI CHÚ ĐỌC MÃ — src/services/system.ts
 * Vai trò: Kiểm tra database sẵn sàng và lấy nội dung chứng từ.
 * Luồng: Readiness thử truy vấn cả ba database; attachment tìm metadata → kiểm tra tồn tại → đọc file và trả bytes cùng loại nội dung.
 * Điểm đọc: readiness, attachment.
 */
import type { Databases } from '../models/database.js';
import * as queries from '../repositories/system.repository.js';
import { check } from '../utils/errors.js';
import { readEvidence } from './storage.js';
export async function readiness(db: Databases) {
  await Promise.all(Object.values(db).map((c) => queries.listDatabaseForReadiness(c)));
}
export async function attachment(db: Databases, id: string) {
  const item = await queries.findTepChungTuForAttachment(db.finance, [id]);
  check(item, 'Không thấy chứng từ', 404);
  return { mediaType: item.media_type, bytes: await readEvidence(item.private_storage_key) };
}
