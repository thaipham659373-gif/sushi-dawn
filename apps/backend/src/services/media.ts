/**
 * GHI CHÚ ĐỌC MÃ — src/services/media.ts
 * Vai trò: Đọc ảnh món và cập nhật ảnh có kiểm tra phiên bản.
 * Luồng: Đọc: tìm món đang bán rồi lấy file; cập nhật: xử lý ảnh, ghi storage → kiểm tra receipt/ETag trong transaction → cập nhật khóa ảnh.
 * Điểm đọc: publicMenuImage, updateMenuImage.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from '../config/env.js';
import type { UIContext } from '../models/context.js';
import type { Databases } from '../models/database.js';
import * as queries from '../repositories/media.repository.js';
import { check } from '../utils/errors.js';
import { digest } from '../utils/security.js';
import { receipt } from './context.js';
import { image } from './image.js';
import { readEvidence } from './storage.js';
import { etag, match } from './ui-common.js';
export async function publicMenuImage(db: Databases, dishId: string) {
  const dish = await queries.findMonAnForPublicMenuImage(db.management, [dishId]);
  check(dish?.image_storage_key, 'Không có ảnh', 404);
  return { dish, bytes: await readEvidence(dish.image_storage_key) };
}
export async function updateMenuImage(id: string, x: UIContext, file?: { buffer: Buffer }) {
  const { db, params, actor } = x;
  check(id === 'QL19' || file, 'Cần file ảnh', 422);
  const bytes = file ? await image(file.buffer, true) : null;
  const key = bytes ? randomUUID() : null;
  if (bytes) {
    await mkdir(env.storage, { recursive: true });
    await writeFile(join(env.storage, key!), bytes, { flag: 'wx', mode: 0o600 });
  }
  return db.management.transaction((c) =>
    receipt(
      c,
      {
        ...x,
        body: { sha256: bytes ? digest(bytes.toString('base64')).toString('hex') : null },
      },
      'ui:' + id,
      async () => {
        const dish = await queries.findMonAnForUpdateForUpdateMenuImage(c, [params.dishId]);
        check(dish, 'Không thấy món', 404);
        match(x, dish);
        const row = await queries.updateMonAnForUpdateMenuImage(c, [params.dishId, key, actor.id]);
        return { dish: row, etag: etag(row) };
      },
    ),
  );
}
