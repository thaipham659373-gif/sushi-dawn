/**
 * GHI CHÚ ĐỌC MÃ — src/services/reports.ts
 * Vai trò: Báo cáo doanh thu, dòng tiền, khách và thời gian phục vụ.
 * Luồng: Kiểm tra khoảng ngày → đổi sang mốc ngày kinh doanh 09:00 giờ Việt Nam → chọn truy vấn báo cáo → trả các dòng kết quả.
 * Điểm đọc: reports.
 */
import type { Context } from '../models/context.js';
import * as queries from '../repositories/reports.repository.js';
import { check } from '../utils/errors.js';
export async function reports(op: string, x: Context) {
  const { from, to } = x.query;
  check(from && to, 'Cần from và to dạng YYYY-MM-DD', 400);
  check(from <= to, 'from phải trước hoặc bằng to', 400);
  const bounds = [from + 'T09:00:00+07:00', to + 'T09:00:00+07:00'];
  if (op === 'cashFlow')
    return (
      await queries.listKhoanThanhToanHieuLucForCashFlow(x.db.finance, [
        ...bounds,
        x.query.limit,
        x.query.offset,
      ])
    ).rows;
  if (op === 'guestReport')
    return (
      await queries.listLuotBuffetForGuestReport(x.db.operations, [
        ...bounds,
        x.query.limit,
        x.query.offset,
      ])
    ).rows;
  if (op === 'revenue')
    return (
      await queries.listHoaDonForRevenue(x.db.finance, [...bounds, x.query.limit, x.query.offset])
    ).rows;
  if (op === 'visitReport')
    return (
      await queries.listLuotBuffetForVisitReport(x.db.operations, [
        ...bounds,
        x.query.limit,
        x.query.offset,
      ])
    ).rows;
  return (
    await queries.listHieuChinhLuongGiaoForReports(x.db.operations, [
      ...bounds,
      x.query.limit,
      x.query.offset,
    ])
  ).rows;
}
