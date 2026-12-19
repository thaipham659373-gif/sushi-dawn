// =============================================================================
// VIEW · Trả tệp (ảnh món, ảnh chứng từ)
// =============================================================================
import type { Response } from 'express';

/** Gửi nội dung tệp với kiểu tệp và header bổ sung (vd. thời gian lưu đệm). */
export function renderFile(
  res: Response,
  type: string,
  bytes: Buffer,
  headers: Record<string, string> = {},
) {
  res.set(headers).type(type).send(bytes);
}
