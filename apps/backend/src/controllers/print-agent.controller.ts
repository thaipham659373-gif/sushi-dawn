// =============================================================================
// CONTROLLER · Chương trình in đặt ở quầy (máy in nhiệt) gọi các API này.
// Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model
// rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày.
// =============================================================================
import * as PrintModel from '../models/print.model.js';
import type { UIContext } from '../models/shared/context.js';

/** IN01 · Chương trình in báo đang chạy. */
export const heartbeat = (x: UIContext) => PrintModel.agentHeartbeat(x);

/** IN02 · Nhận một việc in. */
export const claim = (x: UIContext) => PrintModel.agentClaim(x);

/** IN03 · Lấy nội dung phiếu. */
export const document = (x: UIContext) => PrintModel.agentDocument(x);

/** IN04 · Gia hạn giữ việc in. */
export const renewLease = (x: UIContext) => PrintModel.agentRenewLease(x);

/** IN05 · Ghi bắt đầu một lần in. */
export const startAttempt = (x: UIContext) => PrintModel.agentStartAttempt(x);

/** IN06 · Ghi mốc trước khi gửi máy in. */
export const sending = (x: UIContext) => PrintModel.agentSending(x);

/** IN07 · Báo kết quả in. */
export const result = (x: UIContext) => PrintModel.agentResult(x);
