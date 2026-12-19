// =============================================================================
// CONTROLLER · Web nhân viên · In phiếu và đối chiếu phiếu giấy.
// Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model
// rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày.
// =============================================================================
import * as PaperModel from '../../models/paper.model.js';
import * as PrintModel from '../../models/print.model.js';
import type { UIContext } from '../../models/shared/context.js';

/** NV41 · Hàng đợi in. */
export const jobs = (x: UIContext) => PrintModel.jobsForStaff(x);

/** NV42 · Chi tiết việc in. */
export const job = (x: UIContext) => PrintModel.jobDetail(x);

/** NV43 · In lại có lý do. */
export const reprint = (x: UIContext) => PrintModel.reprintFromStaff(x);

/** NV44 · Ghi kết quả kiểm tra giấy. */
export const resolve = (x: UIContext) => PrintModel.resolveJob(x);

/** NV45 · Kiểm tra một nghiệp vụ ghi trên phiếu giấy. */
export const validatePaper = (x: UIContext) => PaperModel.validate(x);

/** NV46 · Ghi nghiệp vụ đã đối chiếu phiếu giấy. */
export const recordPaper = (x: UIContext) => PaperModel.record(x);
