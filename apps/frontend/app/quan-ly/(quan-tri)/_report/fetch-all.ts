import { api } from '@/lib/api';
import type { Page } from '@/lib/manager-types';

/** Đọc nối các trang (100 dòng / trang) tới tối đa `maxPages`; `complete` = đã đọc hết. */
export async function fetchAll<T>(path: string, maxPages = 30): Promise<{ items: T[]; complete: boolean }> {
  const items: T[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < maxPages; i += 1) {
    const sep = path.includes('?') ? '&' : '?';
    const page: Page<T> = await api<Page<T>>(
      'GET',
      `${path}${sep}limit=100${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`,
    );
    items.push(...page.items);
    cursor = page.nextCursor && page.items.length ? page.nextCursor : null;
    if (!cursor) return { items, complete: true };
  }
  return { items, complete: false };
}
