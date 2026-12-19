/**
 * GHI CHÚ ĐỌC MÃ — src/controllers/docs.controller.ts
 * Vai trò: Trả tài liệu API dưới dạng JSON.
 * Luồng: Nhận yêu cầu tài liệu → gọi bộ sinh OpenAPI legacy/UI → gửi JSON cho client.
 * Điểm đọc: legacyDocs, uiDocs.
 */
import type { RequestHandler } from 'express';
import { openapi } from '../utils/openapi.js';
import { uiOpenapi } from '../utils/ui-openapi.js';
export const legacyDocs: RequestHandler = (_req, res) => {
  res.json(openapi());
};
export const uiDocs: RequestHandler = (_req, res) => {
  res.json(uiOpenapi());
};
