// =============================================================================
// CONTROLLER · Web nhân viên · Bàn & lượt: danh sách bàn, mở lượt, khách, thời gian, máy khách.
// Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model
// rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày.
// =============================================================================
import * as DeviceModel from '../../models/device.model.js';
import type { UIContext } from '../../models/shared/context.js';
import * as TableModel from '../../models/table.model.js';
import * as TicketModel from '../../models/ticket.model.js';
import * as VisitModel from '../../models/visit.model.js';

/** NV01 · Danh sách bàn kèm tình trạng phục vụ. */
export const list = (x: UIContext) => TableModel.listForStaff(x);

/** NV02 · Chi tiết bàn và lượt đang mở. */
export const detail = (x: UIContext) => TableModel.detailForStaff(x);

/** NV03 · Nhân viên mở lượt. */
export const openVisit = (x: UIContext) => VisitModel.openFromStaff(x);

/** NV04 · Chi tiết lượt: vé, thời gian, phí. */
export const visit = (x: UIContext) => VisitModel.detailForStaff(x);

/** NV05 · Thêm khách đến muộn. */
export const addGuests = (x: UIContext) => TicketModel.addLateGuests(x);

/** NV06 · Ghi người lớn / trẻ em rời bàn. */
export const departures = (x: UIContext) => TicketModel.recordDepartures(x);

/** NV07 · Sửa ghi nhầm số khách. */
export const correctGuests = (x: UIContext) => TicketModel.correctGuestCount(x);

/** NV08 · Xem trước phí nâng gói / gia hạn. */
export const quoteTime = (x: UIContext) => VisitModel.quoteTimeChange(x);

/** NV09 · Nâng gói 60 -> 90. */
export const upgrade = (x: UIContext) => VisitModel.upgradeFromStaff(x);

/** NV10 · Gia hạn 30 / 60 phút. */
export const extend = (x: UIContext) => VisitModel.extendFromStaff(x);

/** NV11 · Sửa khoản nâng / gia hạn ghi nhầm. */
export const correctTimeCharge = (x: UIContext) => TicketModel.correctTimeCharge(x);

/** NV12 · Đóng lượt khi khách đã rời. */
export const closeVisit = (x: UIContext) => VisitModel.closeFromStaff(x);

/** NV13 · Các máy khách của lượt. */
export const devices = (x: UIContext) => DeviceModel.listForStaff(x);

/** NV49 · Sửa tên / SĐT của máy khách. */
export const updateDevice = (x: UIContext) => DeviceModel.updateGuestInfo(x);

/** NV16 · Thu hồi máy khách. */
export const revokeDevice = (x: UIContext) => DeviceModel.revokeFromStaff(x);
