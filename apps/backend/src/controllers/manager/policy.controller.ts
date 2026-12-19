// =============================================================================
// CONTROLLER · App quản lý · Gói & chính sách giá.
// Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model
// rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày.
// =============================================================================
import * as PolicyModel from '../../models/policy.model.js';
import type { UIContext } from '../../models/shared/context.js';

/** QL20 · Các phiên bản chính sách. */
export const list = (x: UIContext) => PolicyModel.listForManager(x);

/** QL21 · Chi tiết một phiên bản. */
export const detail = (x: UIContext) => PolicyModel.detailForManager(x);

/** QL22 · Tạo bản nháp chính sách. */
export const create = (x: UIContext) => PolicyModel.createDraft(x);

/** QL23 · Sửa bản nháp. */
export const update = (x: UIContext) => PolicyModel.updateDraft(x);

/** QL24 · Công bố bản nháp. */
export const publish = (x: UIContext) => PolicyModel.publishDraft(x);
