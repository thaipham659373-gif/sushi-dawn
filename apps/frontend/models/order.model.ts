// =============================================================================
// MODEL · Đơn gọi món: gửi, hủy, duyệt, giao, loại phần.
// Mỗi hàm ứng với một API backend (mã API ghi ở đầu dòng mô tả). Controller gọi các hàm này,
// không tự ghép đường dẫn. Lệnh ghi (Command) được gửi qua useCommand để giữ Idempotency-Key.
// =============================================================================
import { api, type ApiOptions, type Command } from '@/models/api';
import { fetchAll, type FetchAllOptions } from '@/models/fetch-all';
import type { Order, OrderCreated } from '@/models/types/guest';
import type { Page, StaffOrder, StaffOrderDetail } from '@/models/types/staff';

/** KH05 · Khách gửi giỏ món. */
export const sendOrder = (options?: ApiOptions) =>
  api<OrderCreated>('POST', `/guest/current/orders`, options);

/** KH04 · Đơn của cả bàn (đọc nối các trang). */
export const tableOrders = (options?: FetchAllOptions) => fetchAll<Order>(`/guest/current/orders`, options);

/** KH07 · Khách hủy đơn chờ của mình. */
export const cancelMyOrder = (orderId: string, options?: ApiOptions) =>
  api<unknown>('POST', `/guest/current/orders/${orderId}/cancel`, options);

/** NV19 · Duyệt / từ chối đơn. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const decideOrder = (orderId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/orders/${orderId}/decisions`,
  body,
});

/** NV20 · Nhân viên hủy đơn chờ. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const cancelOrder = (orderId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/orders/${orderId}/cancellations`,
  body,
});

/** NV17 · Đơn đã duyệt cần giao (cũ trước). */
export const ordersToDeliver = (options?: ApiOptions) =>
  api<Page<StaffOrder>>('GET', `/staff/orders?status=approved&sort=receivedAt%20asc&limit=100`, options);

/** NV24 · Ghi phần đã giao. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const deliverItem = (itemId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/order-items/${itemId}/deliveries`,
  body,
});

/** NV18 · Chi tiết đơn. */
export const orderDetail = (orderId: string, options?: ApiOptions) =>
  api<StaffOrderDetail>('GET', `/staff/orders/${orderId}`, options);

/** NV17 · Danh sách đơn theo bộ lọc. */
export const staffOrders = (query: string, options?: ApiOptions) =>
  api<Page<StaffOrder>>('GET', `/staff/orders?${query}`, options);

/** NV21 · Loại phần chưa giao. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const excludeItem = (itemId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/order-items/${itemId}/exclusions`,
  body,
});

/** NV25 · Sửa lượng giao ghi nhầm. Trả về mô tả lệnh; controller gửi bằng useCommand. */
export const correctDelivery = (deliveryId: string, body?: unknown): Command => ({
  method: 'POST',
  path: `/staff/deliveries/${deliveryId}/corrections`,
  body,
});

/** NV17 · Đơn của một lượt (mới trước). */
export const ordersOfVisit = (visitId: string, options?: ApiOptions) =>
  api<Page<StaffOrder>>('GET', `/staff/orders?visitId=${visitId}&sort=receivedAt%20desc&limit=50`, options);
