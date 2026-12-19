// =============================================================================
// CONTROLLER · API cũ (Bearer token, tài liệu docs/API.md)
// -----------------------------------------------------------------------------
// Mỗi dòng trong config/legacy-catalog.ts ghi (nhóm, thao tác). Controller tìm hàm Model theo tên thao tác
// trong bảng models/shared/run.ts rồi chạy. Giữ lại để các script và tài liệu cũ vẫn dùng được.
// =============================================================================
import type { Request, RequestHandler, Response } from 'express';
import type { Endpoint } from '../config/legacy-catalog.js';
import { pingAll } from '../models/db.js';
import * as InvoiceModel from '../models/invoice.model.js';
import type { Context } from '../models/shared/context.js';
import { action } from '../models/shared/run.js';
import { ApiError } from '../utils/errors.js';
import { renderFile } from '../views/file.view.js';
import { renderJson, renderLegacy } from '../views/json.view.js';

/** Thao tác tạo mới trả 201, còn lại 200 (như bản đầu). */
const CREATED = [
  'createAccount',
  'createGroup',
  'createDish',
  'createPolicy',
  'createTable',
  'openVisit',
  'createOrder',
  'createBank',
  'createPrinter',
  'createAgent',
];

export async function handle(e: Endpoint, x: Context, _req: Request, res: Response) {
  if (e.action === 'live') return renderLegacy(res, 200, { status: 'ok' });
  if (e.action === 'ready') {
    try {
      await pingAll(x.db);
    } catch {
      throw new ApiError(503, 'NOT_READY', 'Một hoặc nhiều database chưa sẵn sàng');
    }
    return renderJson(res, 200, { data: { status: 'ready' } });
  }
  if (e.action === 'attachment') {
    const file = await InvoiceModel.attachmentFile(x.db, x.params.attachmentId);
    return renderFile(res, file.mediaType, file.bytes);
  }
  if (e.service === 'system') throw new Error('System endpoint is handled above');
  const fn = action(e.service, e.action);
  if (!fn) throw new Error(`Unknown ${e.service} action ${e.action}`);
  const result = await fn(x);
  renderLegacy(res, e.method === 'post' && CREATED.includes(e.action) ? 201 : 200, result);
}

/** Hàm Express cho một dòng của config/legacy-catalog.ts; ngữ cảnh do middlewares/legacy-request.ts chuẩn bị. */
export const handler =
  (e: Endpoint): RequestHandler =>
  (req, res) =>
    handle(e, res.locals.ctx as Context, req, res);
