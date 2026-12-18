// =============================================================================
// MODEL · Thực đơn: món, nhóm món, ảnh, còn / hết món.
// Mỗi hàm ứng với một API backend (mã API ghi ở đầu dòng mô tả). Controller gọi các hàm này,
// không tự ghép đường dẫn. Lệnh ghi (Command) được gửi qua useCommand để giữ Idempotency-Key.
// =============================================================================
import { api, type ApiOptions, type Command } from '@/models/api';
import { fetchAll, type FetchAllOptions } from '@/models/fetch-all';
import type { Dish } from '@/models/types/guest';
import type { DishDetail } from '@/models/types/manager';
import type { AvailabilityDish } from '@/models/types/staff';

/** KH03 · Thực đơn của khách (đọc hết các trang) (đọc nối các trang). */
export const guestMenu = (options?: FetchAllOptions) => fetchAll<Dish>(`/guest/current/menu`, options);

/** QL16 · Đọc một món (kèm ETag). */
export const dishDetail = (dishId: string, options?: ApiOptions) =>
  api<DishDetail>('GET', `/manager/menu/dishes/${dishId}`, options);

/** QL15 · Thêm món. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const createDish = (body?: unknown): Command => ({
  method: 'POST',
  path: `/manager/menu/dishes`,
  body,
});

/** QL17 · Sửa / lưu trữ / khôi phục món. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const updateDish = (dishId: string, body?: unknown): Command => ({
  method: 'PATCH',
  path: `/manager/menu/dishes/${dishId}`,
  body,
});

/** QL18 · Thay ảnh món. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const setDishImage = (dishId: string, body?: unknown): Command => ({
  method: 'PUT',
  path: `/manager/menu/dishes/${dishId}/image`,
  body,
});

/** QL19 · Gỡ ảnh món. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const removeDishImage = (dishId: string, body?: unknown): Command => ({
  method: 'DELETE',
  path: `/manager/menu/dishes/${dishId}/image`,
  body,
});

/** QL12 · Thêm nhóm món. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const createGroup = (body?: unknown): Command => ({
  method: 'POST',
  path: `/manager/menu/groups`,
  body,
});

/** QL13 · Sửa / lưu trữ / khôi phục nhóm. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const updateGroup = (groupId: string, body?: unknown): Command => ({
  method: 'PATCH',
  path: `/manager/menu/groups/${groupId}`,
  body,
});

/** NV22 · Món để bật/tắt còn món (đọc nối các trang). */
export const availabilityList = (options?: FetchAllOptions) =>
  fetchAll<AvailabilityDish>(`/staff/menu/availability`, options);

/** NV23 · Bật/tắt còn món. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const setAvailability = (dishId: string, body?: unknown): Command => ({
  method: 'PATCH',
  path: `/staff/menu/dishes/${dishId}/availability`,
  body,
});
