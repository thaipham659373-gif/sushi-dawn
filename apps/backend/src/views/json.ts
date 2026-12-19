/**
 * GHI CHÚ ĐỌC MÃ — src/views/json.ts
 * Vai trò: Định dạng phản hồi JSON của API.
 * Luồng: Nhận kết quả từ controller → legacy gói data/requestId; UI chuyển camelCase, gắn ETag/meta → gửi HTTP response.
 * Điểm đọc: legacyJson, sendUiJson.
 */
import type { Response } from 'express';
import { camel } from '../utils/serialization.js';
/** JSON representations are the API's view; HTML rendering lives in apps/frontend. */
export function legacyJson(data: unknown, requestId: string) {
  return { data: data ?? null, requestId };
}
export function sendUiJson(res: Response, result: unknown, status: number) {
  const payload = camel(result);
  if (payload?.etag) res.setHeader('ETag', payload.etag);
  res
    .status(status)
    .json({
      data: payload,
      meta: { requestId: res.locals.requestId, serverTime: new Date().toISOString() },
    });
}
