/**
 * GHI CHÚ ĐỌC MÃ — src/services/storage.ts
 * Vai trò: Lưu và đọc file chứng từ riêng tư.
 * Luồng: Kiểm tra base64/dung lượng/định dạng → ghi file bằng khóa UUID → ghi metadata qua repository; khi đọc kiểm tra khóa trước khi lấy file.
 * Điểm đọc: evidence, readEvidence.
 */
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from '../config/env.js';
import type { Connection } from '../models/database.js';
import { insertEvidence } from '../repositories/storage.repository.js';
import { check } from '../utils/errors.js';
export async function evidence(
  c: Connection,
  data: any,
  owner: 'payment_id' | 'refund_id',
  id: string,
  actorId: string,
) {
  check(data, 'Chuyển khoản bắt buộc ảnh chứng từ', 400);
  check(
    /^[A-Za-z0-9+/]*={0,2}$/.test(data.base64) && data.base64.length % 4 === 0,
    'Base64 không hợp lệ',
    400,
  );
  const bytes = Buffer.from(data.base64, 'base64');
  check(bytes.length > 0 && bytes.length <= 5 * 1024 * 1024, 'Ảnh tối đa 5 MB', 400);
  const valid =
    data.mediaType === 'image/png'
      ? bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
      : data.mediaType === 'image/jpeg'
        ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
        : bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
  check(valid, 'Nội dung không khớp định dạng ảnh', 400);
  const key = randomUUID();
  await mkdir(env.storage, { recursive: true });
  await writeFile(join(env.storage, key), bytes, { flag: 'wx', mode: 0o600 });
  // A rollback may leave an unreferenced file; never expose the directory statically.
  await insertEvidence(c, owner, [
    id,
    key,
    data.mediaType,
    bytes.length,
    createHash('sha256').update(bytes).digest(),
    actorId,
  ]);
}
export async function readEvidence(key: string) {
  check(/^[0-9a-f-]{36}$/.test(key), 'Khóa lưu trữ không hợp lệ', 400);
  return readFile(join(env.storage, key));
}
