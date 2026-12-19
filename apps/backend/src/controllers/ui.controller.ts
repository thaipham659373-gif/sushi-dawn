// =============================================================================
// CONTROLLER · Khung chung cho API giao diện (ui-v1)
// -----------------------------------------------------------------------------
// routes/ui.routes.ts chọn hàm controller theo mã API (KH01, NV32, QL18...). Hàm respond ở đây
// chạy hàm đó với "ngữ cảnh" middlewares/ui-request.ts đã chuẩn bị, rồi đưa kết quả cho View
// JSON (views/json.view.ts). Hàm nào tự trả kết quả (cookie, ảnh, luồng sự kiện) thì View bỏ qua.
// =============================================================================
import type { Request, RequestHandler, Response } from 'express';
import type { UIContext } from '../models/shared/context.js';
import { renderUi } from '../views/json.view.js';

/** Một hàm controller của API giao diện: nhận ngữ cảnh, trả dữ liệu thô cho View. */
export type UiHandler = (x: UIContext, req: Request, res: Response) => unknown;

export function respond(handler: UiHandler, successStatus: number): RequestHandler {
  return async (req, res) => {
    const result = await handler(res.locals.ctx as UIContext, req, res);
    if (!res.headersSent) renderUi(res, successStatus, result);
  };
}
