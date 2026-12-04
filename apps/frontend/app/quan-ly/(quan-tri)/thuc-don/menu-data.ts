import { api } from '@/lib/api';
import type { Dish, MenuGroup, Page } from '@/lib/manager-types';

// Đọc toàn bộ nhóm món / món cho màn quản lý (API giới hạn 100 mỗi trang → đọc nối trang).

async function all<T>(path: string): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const sep: string = path.includes('?') ? '&' : '?';
    const page: Page<T> = await api<Page<T>>(
      'GET',
      `${path}${sep}limit=100${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`,
    );
    items.push(...page.items);
    cursor = page.nextCursor && page.items.length ? page.nextCursor : null;
  } while (cursor);
  return items;
}

export const loadGroups = () => all<MenuGroup>('/manager/menu/groups');
export const loadDishes = () => all<Dish>('/manager/menu/dishes');

/** So khớp tìm kiếm không phân biệt hoa thường / dấu. */
export const fold = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Ảnh món: tối đa 5 MB (giới hạn upload của server), server tự thu về 400×400 WebP. */
export const IMAGE_MAX = 5 * 1024 * 1024;
export const IMAGE_TYPES = 'image/jpeg,image/png,image/webp';
