// =============================================================================
// CONTROLLER · App quản lý · Tra cứu bill, chi tiết lượt, ảnh chứng từ (chỉ xem).
// Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model
// rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày.
// =============================================================================
import type { Request, Response } from 'express';
import * as InvoiceModel from '../../models/invoice.model.js';
import type { UIContext } from '../../models/shared/context.js';
import * as VisitModel from '../../models/visit.model.js';
import { renderFile } from '../../views/file.view.js';

/** QL09 · Lịch sử một lượt (quản lý). */
export const visit = (x: UIContext) => VisitModel.detailForManager(x);

/** QL07 · Tra cứu bill. */
export const list = (x: UIContext) => InvoiceModel.listForManager(x);

/** QL08 · Chi tiết bill, giao dịch, hoàn tiền. */
export const detail = (x: UIContext) => InvoiceModel.detailForManager(x);

/** QL10 · Xem ảnh chứng từ giao dịch (ảnh riêng tư, phải đăng nhập). */
export async function attachment(x: UIContext, _req: Request, res: Response) {
  const file = await InvoiceModel.attachmentFile(x.db, x.params.attachmentId);
  renderFile(res, file.mediaType, file.bytes);
}
