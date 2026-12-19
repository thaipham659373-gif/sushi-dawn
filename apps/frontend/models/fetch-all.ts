// ============================================================================
// models/fetch-all.ts — LẤY HẾT MỘT DANH SÁCH NHIỀU TRANG
// ----------------------------------------------------------------------------
// Backend trả danh sách từng trang: { items: [...], nextCursor: 'mã trang sau' | null }.
// Hàm này gọi api() lặp lại, trang sau nối vào trang trước, tới khi hết trang.
// Ví dụ: thực đơn 120 món, mỗi trang 100 → gọi 2 lần → trả về đủ 120 món.
// Dùng ở: thực đơn khách (MenuScreen), đơn khách (OrdersScreen), Còn/hết món (AvailabilityScreen),
//         Bàn & QR (TablesScreen), thực đơn quản lý (menu-data.ts), 3 màn báo cáo.
// ============================================================================

// dùng hàm gọi backend chung (models/api.ts)
import { api } from '@/models/api';

/**
 * Đọc nối các trang của một API danh sách `{ items, nextCursor }` (tối đa `maxPages` trang).
 * `complete` = đã đọc hết; màn báo cáo dùng để nhắc "chưa đủ dữ liệu".
 */
// Vào:  path     : đường dẫn API danh sách, ví dụ '/guest/current/menu'
//       limit    : số dòng mỗi trang (mặc định 100)
//       maxPages : đọc tối đa bao nhiêu trang (mặc định 30) — để không lặp mãi
// Ra:   { items: mọi dòng đã đọc, complete: đã đọc hết hay chưa }
/** Lựa chọn khi đọc nối trang: số dòng mỗi trang, số trang tối đa. */
export type FetchAllOptions = { limit?: number; maxPages?: number };

export async function fetchAll<T>(
  path: string,
  { limit = 100, maxPages = 30 }: FetchAllOptions = {},
): Promise<{ items: T[]; complete: boolean }> {
  // chỗ gom tất cả các dòng
  const items: T[] = [];
  // mã trang tiếp theo; lần đầu chưa có
  let cursor: string | null = null;
  // lặp tối đa maxPages lần
  for (let i = 0; i < maxPages; i += 1) {
    // đường dẫn đã có '?' thì nối thêm bằng '&', chưa có thì bằng '?'
    const sep = path.includes('?') ? '&' : '?';
    // gọi 1 trang. Ví dụ lần 2: '/guest/current/menu?limit=100&cursor=abc'
    const page: { items: T[]; nextCursor: string | null } = await api(
      'GET',
      `${path}${sep}limit=${limit}${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`,
    );
    // nối các dòng của trang này vào danh sách chung
    items.push(...page.items);
    // còn trang sau (và trang này không rỗng) → nhớ mã trang sau; không thì dừng
    cursor = page.nextCursor && page.items.length ? page.nextCursor : null;
    // hết trang → trả về, đánh dấu đã đọc đủ
    if (!cursor) return { items, complete: true };
  }
  // đọc đủ maxPages trang mà vẫn còn → trả phần đã có, đánh dấu CHƯA đủ
  return { items, complete: false };
}
