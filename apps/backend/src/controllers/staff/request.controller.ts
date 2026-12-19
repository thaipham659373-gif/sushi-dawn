// =============================================================================
// CONTROLLER · Web nhân viên · Yêu cầu từ bàn: gọi nhân viên, yêu cầu thanh toán.
// Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model
// rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày.
// =============================================================================
import * as RequestModel from '../../models/request.model.js';
import type { UIContext } from '../../models/shared/context.js';

/** NV26 · Hàng chờ gọi nhân viên. */
export const assistance = (x: UIContext) => RequestModel.listAssistance(x);

/** NV29 · Danh sách yêu cầu thanh toán. */
export const paymentRequests = (x: UIContext) => RequestModel.listPaymentRequests(x);

/** NV27 · Tiếp nhận gọi nhân viên. */
export const acceptAssistance = (x: UIContext) => RequestModel.acceptAssistance(x);

/** NV28 · Ghi hỗ trợ xong. */
export const completeAssistance = (x: UIContext) => RequestModel.completeAssistance(x);

/** NV30 · Tiếp nhận yêu cầu thanh toán. */
export const handlePaymentRequest = (x: UIContext) => RequestModel.handlePaymentRequest(x);
