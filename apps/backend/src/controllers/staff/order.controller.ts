// =============================================================================
// CONTROLLER · Web nhân viên · Đơn gọi món: duyệt, giao món, loại phần, còn / hết món.
// Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model
// rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày.
// =============================================================================
import * as MenuModel from '../../models/menu.model.js';
import * as OrderModel from '../../models/order.model.js';
import type { UIContext } from '../../models/shared/context.js';

/** NV17 · Hàng chờ / danh sách đơn. */
export const list = (x: UIContext) => OrderModel.listForStaff(x);

/** NV18 · Chi tiết đơn + lịch sử giao. */
export const detail = (x: UIContext) => OrderModel.detailForStaff(x);

/** NV19 · Duyệt / duyệt một phần / từ chối đơn. */
export const decide = (x: UIContext) => OrderModel.decide(x);

/** NV20 · Nhân viên hủy đơn chờ. */
export const cancel = (x: UIContext) => OrderModel.cancelByStaff(x);

/** NV21 · Loại phần chưa giao. */
export const exclude = (x: UIContext) => OrderModel.excludeItem(x);

/** NV24 · Ghi phần đã giao. */
export const deliver = (x: UIContext) => OrderModel.recordDelivery(x);

/** NV25 · Sửa lượng giao ghi nhầm. */
export const correctDelivery = (x: UIContext) => OrderModel.correctDelivery(x);

/** NV22 · Danh sách món để bật/tắt còn món. */
export const availability = (x: UIContext) => MenuModel.availabilityList(x);

/** NV23 · Bật/tắt còn món. */
export const setAvailability = (x: UIContext) => MenuModel.setAvailabilityFromStaff(x);
