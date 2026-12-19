// =============================================================================
// CONTROLLER · App quản lý · Tài khoản nhận chuyển khoản.
// Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model
// rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày.
// =============================================================================
import * as BankAccountModel from '../../models/bank-account.model.js';
import type { UIContext } from '../../models/shared/context.js';

/** QL25 · Tài khoản nhận chuyển khoản hiện hành. */
export const current = (x: UIContext) => BankAccountModel.current(x);

/** QL26 · Lưu tài khoản nhận chuyển khoản. */
export const save = (x: UIContext) => BankAccountModel.save(x);
