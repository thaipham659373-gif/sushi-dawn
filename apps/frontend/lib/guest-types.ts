// Kiểu dữ liệu theo phản hồi thật của backend (đã chạy thử 23/11), không theo mô tả cũ
// trong ui-catalog.json. Khi backend đổi, sửa ở đây trước.

export type GuestSession = {
  table: { id: string; code: string; label: string };
  device: { id: string; guestName: string; phoneNumber: string };
  visit: {
    id: string;
    status: 'open' | 'closed' | string;
    currentPackageMinutes: number;
    openedAt: string;
    orderDeadline: string;
    closedAt: string | null;
  };
  serverTime: string;
  canOrder: boolean;
  requestedPayment: boolean;
  chatLastMessageAt: string | null;
  /** Chỉ có ở KH02 (GET /guest/current); sự kiện SSE `state` không gửi lại. */
  csrfToken?: string;
};

export type Dish = {
  id: string;
  menuGroupId: string;
  groupName: string;
  name: string;
  description: string | null;
  portionUnit: string;
  portionSpec: string;
  contentVersion: string;
  available: boolean;
  active: boolean;
  sortOrder: number;
  imageUrl: string | null;
};

export type Page<T> = { items: T[]; nextCursor: string | null };

export type OrderCreated = { id: string; status: string; receivedAt: string };

export type OrderStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'completed';

export type OrderItem = {
  id: string;
  dishId: string;
  dishNameSnapshot: string;
  portionSpecSnapshot: string;
  requestedQuantity: number;
  /** 0 khi đơn còn chờ; nhân viên có thể nhận ít hơn số khách gọi. */
  approvedQuantity: number;
  /** Số phần đã mang ra bàn. */
  served: number;
  /** Số phần bị loại sau khi đã nhận (bếp hết món...). */
  excludedAfter: number;
  note: string;
};

export type Order = {
  id: string;
  status: OrderStatus;
  /** Phiên máy đã gọi đơn: so với session.device.id để biết đơn của mình. */
  creatorSessionId: string | null;
  guestName: string | null;
  note: string;
  receivedAt: string;
  cancelledAt: string | null;
  cancellationReason: string | null;
  items: OrderItem[];
};
