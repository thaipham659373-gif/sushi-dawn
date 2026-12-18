// =============================================================================
// MODEL · Bàn ăn: kiểm tra QR, danh sách bàn, mã QR, mở lượt.
// Mỗi hàm ứng với một API backend (mã API ghi ở đầu dòng mô tả). Controller gọi các hàm này,
// không tự ghép đường dẫn. Lệnh ghi (Command) được gửi qua useCommand để giữ Idempotency-Key.
// =============================================================================
import { api, type ApiOptions } from '@/models/api';
import { fetchAll, type FetchAllOptions } from '@/models/fetch-all';
import type { Entry } from '@/models/types/guest';
import type { DiningTable, Page as ManagerPage, TableQr } from '@/models/types/manager';
import type { Page as StaffPage, StaffTable } from '@/models/types/staff';

/** CC02 · Kiểm tra mã QR của bàn (mã bàn + khóa k trong link). */
export const checkEntry = (tableCode: string, tableKey: string, options?: ApiOptions) =>
  api<Entry>(
    'GET',
    `/public/tables/${encodeURIComponent(tableCode)}/entry?k=${encodeURIComponent(tableKey)}`,
    options,
  );

/** QL32 · Trang đầu danh sách bàn. */
export const managerTables = (options?: ApiOptions) =>
  api<ManagerPage<DiningTable>>('GET', `/manager/tables?limit=100`, options);

/** QL32 · Tất cả bàn (đọc nối các trang) (đọc nối các trang). */
export const allTables = (options?: FetchAllOptions) => fetchAll<DiningTable>(`/manager/tables`, options);

/** QL31 · Link QR cố định của bàn. */
export const tableQr = (tableId: string, options?: ApiOptions) =>
  api<TableQr>('GET', `/manager/tables/${tableId}/qr`, options);

/** NV01 · Danh sách bàn + tình trạng phục vụ. */
export const staffTables = (options?: ApiOptions) =>
  api<StaffPage<StaffTable>>('GET', `/staff/tables?limit=100`, options);

/** NV03 · Mở lượt buffet cho bàn. */
export const openVisit = (tableId: string, options?: ApiOptions) =>
  api<unknown>('POST', `/staff/tables/${tableId}/visits`, options);
