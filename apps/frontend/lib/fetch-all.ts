import { api } from './api';

/**
 * Đọc nối các trang của một API danh sách `{ items, nextCursor }` (tối đa `maxPages` trang).
 * `complete` = đã đọc hết; màn báo cáo dùng để nhắc "chưa đủ dữ liệu".
 */
export async function fetchAll<T>(
  path: string,
  { limit = 100, maxPages = 30 }: { limit?: number; maxPages?: number } = {},
): Promise<{ items: T[]; complete: boolean }> {
  const items: T[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < maxPages; i += 1) {
    const sep = path.includes('?') ? '&' : '?';
    const page: { items: T[]; nextCursor: string | null } = await api(
      'GET',
      `${path}${sep}limit=${limit}${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`,
    );
    items.push(...page.items);
    cursor = page.nextCursor && page.items.length ? page.nextCursor : null;
    if (!cursor) return { items, complete: true };
  }
  return { items, complete: false };
}
