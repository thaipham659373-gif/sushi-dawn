import { fetchAll } from '@/models/fetch-all';
import type { Dish, MenuGroup } from '@/models/types/manager';

// Đọc toàn bộ nhóm món / món cho màn quản lý (API giới hạn 100 mỗi trang → đọc nối trang).
export const loadGroups = async () => (await fetchAll<MenuGroup>('/manager/menu/groups')).items;
export const loadDishes = async () => (await fetchAll<Dish>('/manager/menu/dishes')).items;

/** So khớp tìm kiếm không phân biệt hoa thường / dấu. */
export const fold = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Ảnh món: tối đa 5 MB (giới hạn upload của server), server tự thu về 400×400 WebP. */
export const IMAGE_MAX = 5 * 1024 * 1024;
export const IMAGE_TYPES = 'image/jpeg,image/png,image/webp';
