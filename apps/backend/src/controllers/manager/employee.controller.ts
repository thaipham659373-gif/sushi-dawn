// =============================================================================
// CONTROLLER · App quản lý · Tài khoản nhân viên.
// Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model
// rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày.
// =============================================================================
import * as AccountModel from '../../models/account.model.js';
import type { UIContext } from '../../models/shared/context.js';

/** QL27 · Danh sách nhân viên. */
export const list = (x: UIContext) => AccountModel.listEmployees(x);

/** QL28 · Tạo tài khoản nhân viên. */
export const create = (x: UIContext) => AccountModel.createEmployee(x);

/** QL29 · Sửa tên / khóa / mở nhân viên. */
export const update = (x: UIContext) => AccountModel.updateEmployee(x);

/** QL30 · Đặt lại mật khẩu nhân viên. */
export const resetCredentials = (x: UIContext) => AccountModel.resetEmployeeCredentials(x);
