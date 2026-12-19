// =============================================================================
// CONTROLLER · App quản lý · Báo cáo doanh thu, tiền vào/ra, khách, thời gian phục vụ.
// Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model
// rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày.
// =============================================================================
import * as ReportModel from '../../models/report.model.js';
import type { UIContext } from '../../models/shared/context.js';

/** QL01 · Tổng quan doanh thu / khách. */
export const overview = (x: UIContext) => ReportModel.overview(x);

/** QL02 · Doanh thu theo ngày / tháng / năm. */
export const revenue = (x: UIContext) => ReportModel.revenueReport(x);

/** QL03 · Tiền vào và tiền trả khách. */
export const cashFlow = (x: UIContext) => ReportModel.cashFlowReport(x);

/** QL04 · Thống kê khách. */
export const guests = (x: UIContext) => ReportModel.guestReport(x);

/** QL05 · Thời gian dùng bàn. */
export const tableTimes = (x: UIContext) => ReportModel.tableTimes(x);

/** QL06 · Thời gian chờ món. */
export const dishWaitTimes = (x: UIContext) => ReportModel.dishWaitTimes(x);
