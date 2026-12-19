// =============================================================================
// CONTROLLER · App quản lý · Bàn & mã QR.
// Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model
// rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày.
// =============================================================================
import type { UIContext } from '../../models/shared/context.js';
import * as TableModel from '../../models/table.model.js';

/** QL32 · Danh sách bàn cho quản lý. */
export const list = (x: UIContext) => TableModel.listForManager(x);

/** QL31 · Đường dẫn QR cố định của bàn. */
export const qr = (x: UIContext) => TableModel.qrLink(x);
