// =============================================================================
// CONTROLLER · Web nhân viên · Bill & thu tiền: chốt bill, thu tiền, hoàn tiền, in phiếu.
// Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model
// rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày.
// =============================================================================
import type { Request, Response } from 'express';
import * as InvoiceModel from '../../models/invoice.model.js';
import * as PaymentModel from '../../models/payment.model.js';
import type { UIContext } from '../../models/shared/context.js';
import { renderFile } from '../../views/file.view.js';

/** NV31 · Bill, giao dịch và số còn thiếu. */
export const invoice = (x: UIContext) => InvoiceModel.billForStaff(x);

/** NV32 · Chốt bill. */
export const checkout = (x: UIContext) => InvoiceModel.checkoutFromStaff(x);

/** NV33 · Hủy chốt bill. */
export const cancelCheckout = (x: UIContext) => InvoiceModel.cancelCheckoutFromStaff(x);

/** NV34 · Xem trước phiếu giấy. */
export const paperPreview = (x: UIContext) => InvoiceModel.paperPreviewForStaff(x);

/** NV35 · In phiếu tạm tính / bill. */
export const print = (x: UIContext) => InvoiceModel.printPaper(x);

/** NV36 · Ghi khoản thu (tiền mặt / chuyển khoản). */
export const recordPayment = (x: UIContext) => PaymentModel.recordFromStaff(x);

/** NV37 · Xác nhận thu đủ. */
export const confirmPayment = (x: UIContext) => PaymentModel.confirmFromStaff(x);

/** NV38 · Sửa khoản thu. */
export const correctPayment = (x: UIContext) => PaymentModel.correctFromStaff(x);

/** NV39 · Hoàn tiền. */
export const refund = (x: UIContext) => PaymentModel.refundFromStaff(x);

/** NV40 · Xem ảnh chứng từ giao dịch (ảnh riêng tư, phải đăng nhập). */
export async function attachment(x: UIContext, _req: Request, res: Response) {
  const file = await InvoiceModel.attachmentFile(x.db, x.params.attachmentId);
  renderFile(res, file.mediaType, file.bytes);
}
