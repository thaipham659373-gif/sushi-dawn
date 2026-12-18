// =============================================================================
// MODEL · Báo cáo cho quản lý.
// Mỗi hàm ứng với một API backend (mã API ghi ở đầu dòng mô tả). Controller gọi các hàm này,
// không tự ghép đường dẫn. Lệnh ghi (Command) được gửi qua useCommand để giữ Idempotency-Key.
// =============================================================================
import { api, type ApiOptions } from '@/models/api';
import { fetchAll, type FetchAllOptions } from '@/models/fetch-all';
import type {
  CashMovement,
  DishWaitRow,
  GuestRow,
  ReportOverview,
  RevenueRow,
  TableTimeRow,
} from '@/models/types/manager';

/** QL02 · Doanh thu theo ngày / tháng / năm. */
export const revenue = (query: string, options?: ApiOptions) =>
  api<{ items: RevenueRow[] }>('GET', `/manager/reports/revenue?${query}`, options);

/** QL03 · Giao dịch tiền vào / ra (đọc nối các trang). */
export const cashFlow = (query: string, options?: FetchAllOptions) =>
  fetchAll<CashMovement>(`/manager/reports/cash-flow?${query}`, options);

/** QL04 · Thống kê khách. */
export const guests = (query: string, options?: ApiOptions) =>
  api<{ items: GuestRow[] }>('GET', `/manager/reports/guests?${query}`, options);

/** QL01 · Tổng quan doanh thu / khách. */
export const overview = (query: string, options?: ApiOptions) =>
  api<ReportOverview>('GET', `/manager/reports/overview?${query}`, options);

/** QL05 · Thời gian dùng bàn (đọc nối các trang). */
export const tableTimes = (query: string, options?: FetchAllOptions) =>
  fetchAll<TableTimeRow>(`/manager/reports/table-times?${query}`, options);

/** QL06 · Thời gian chờ món (đọc nối các trang). */
export const dishWaitTimes = (query: string, options?: FetchAllOptions) =>
  fetchAll<DishWaitRow>(`/manager/reports/dish-wait-times?${query}`, options);
