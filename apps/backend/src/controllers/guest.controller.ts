// =============================================================================
// CONTROLLER · Web khách: vào bàn bằng QR, thực đơn, gọi món, đơn, hóa đơn, gọi nhân viên.
// Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model
// rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày.
// =============================================================================
import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { customerInformation, parseCustomer, verifyTurnstile } from '../models/customer.model.js';
import * as DeviceModel from '../models/device.model.js';
import * as InvoiceModel from '../models/invoice.model.js';
import * as MenuModel from '../models/menu.model.js';
import * as OrderModel from '../models/order.model.js';
import * as RequestModel from '../models/request.model.js';
import type { UIContext } from '../models/shared/context.js';
import * as TableModel from '../models/table.model.js';
import { verifyTable } from '../models/table.model.js';
import { cookie } from '../utils/cookie.js';
import { check } from '../utils/errors.js';
import { csrf } from '../utils/signing.js';

/** KH02 · Phiên máy khách + lượt + quyền gọi món. */
export async function current(x: UIContext) {
  const result = await DeviceModel.currentSession(x);
  result.csrfToken = csrf(x.sessionToken!);
  return result;
}

/** KH04 · Đơn của cả bàn. */
export const orders = (x: UIContext) => OrderModel.listForGuest(x);

/** KH06 · Chi tiết một đơn của bàn. */
export const order = (x: UIContext) => OrderModel.detailForGuest(x);

/** KH13 · Khách sửa đơn đang chờ. */
export const editOrder = (x: UIContext) => OrderModel.editByGuest(x);

/** KH05 · Khách gửi giỏ món thành đơn. */
export const createOrder = (x: UIContext) => OrderModel.createByGuest(x);

/** KH07 · Khách hủy đơn chờ của mình. */
export const cancelOrder = (x: UIContext) => OrderModel.cancelFromGuest(x);

/** KH09 · Yêu cầu thanh toán của bàn. */
export const paymentRequest = (x: UIContext) => RequestModel.currentPaymentRequest(x);

/** KH10 · Khách bấm Yêu cầu thanh toán. */
export const requestPayment = (x: UIContext) => RequestModel.createPaymentRequest(x);

/** KH11 · Yêu cầu hỗ trợ đang chờ. */
export const assistanceRequest = (x: UIContext) => RequestModel.currentAssistanceRequest(x);

/** KH12 · Khách bấm Gọi nhân viên. */
export const callStaff = (x: UIContext) => RequestModel.createAssistanceRequest(x);

/** KH03 · Thực đơn cho khách. */
export const menu = (x: UIContext) => MenuModel.menuForGuest(x);

/** KH08 · Hóa đơn tạm tính / đã chốt của bàn. */
export const bill = (x: UIContext) => InvoiceModel.billForGuest(x);

/**
 * KH01 · Khách quét QR bàn, nhập tên + SĐT để vào bàn.
 * 1. Kiểm tra bàn và khóa QR  2. Kiểm tra tên / SĐT  3. Xác minh Turnstile (chống bot)
 * 4. Model tạo phiên máy (hoặc dùng lại phiên cũ khi quét lại)  5. Đặt cookie sd_guest
 */
export async function activate(x: UIContext, req: Request, res: Response) {
  const { db, body } = x;
  check(
    !('activationCode' in Object(body)) && !('visitQr' in Object(body)),
    'Use the fixed table QR',
    422,
  );
  const table = await TableModel.findActiveByCode(db, body.tableCode);
  verifyTable(table, body.tableKey);
  const customer = parseCustomer(customerInformation, body);
  await verifyTurnstile(body.turnstileToken, req.ip);
  const activation = await DeviceModel.activate(db, table!.id, customer, cookie(req, 'sd_guest'));
  res.cookie('sd_guest', activation.token, {
    httpOnly: true,
    secure: env.production,
    sameSite: env.production ? 'none' : 'lax',
    path: '/api/v1',
    maxAge: 7 * 24 * 3600000,
  });
  const now = await DeviceModel.currentSession({
    ...x,
    actor: { kind: 'device', id: activation.id, visitId: activation.visit_id },
  });
  return {
    device: now.device,
    visit: now.visit,
    permissions: {
      canView: true,
      canOrder: now.canOrder,
      canRequestAssistance: !now.requestedPayment,
    },
    csrfToken: csrf(activation.token),
  };
}
