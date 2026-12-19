// =============================================================================
// VIEW · Trả dữ liệu dạng JSON
// -----------------------------------------------------------------------------
// Controller chỉ đưa "dữ liệu thô" (dòng CSDL, tên cột snake_case). View lo việc trình bày:
//   - đổi tên trường sang camelCase cho giao diện,
//   - bọc theo đúng khuôn trả về của API,
//   - gắn header ETag khi dữ liệu có phiên bản (để sửa có If-Match).
// =============================================================================
import type { Response } from 'express';
import { camel } from '../utils/case.js';

/** API giao diện (ui-v1): { data, meta: { requestId, serverTime } }. */
export function renderUi(res: Response, status: number, result: unknown) {
  const payload = camel(result);
  if (payload?.etag) res.setHeader('ETag', payload.etag);
  res.status(status).json({
    data: payload,
    meta: { requestId: res.locals.requestId, serverTime: new Date().toISOString() },
  });
}

/** API cũ (Bearer token): { data, requestId } — giữ nguyên tên cột như bản đầu. */
export function renderLegacy(res: Response, status: number, result: unknown) {
  res.status(status).json({ data: result ?? null, requestId: res.locals.requestId });
}

/** Trả nguyên một tài liệu JSON, không bọc thêm (tài liệu OpenAPI, kiểm tra sẵn sàng). */
export function renderJson(res: Response, status: number, body: unknown) {
  res.status(status).json(body);
}

/** Thành công không có nội dung (vd. đăng xuất). */
export function renderNoContent(res: Response) {
  res.status(204).end();
}
