// ============================================================================
// models/types/guest.ts — MÔ TẢ DẠNG DỮ LIỆU PHẦN KHÁCH
// ----------------------------------------------------------------------------
// "type" chỉ mô tả dữ liệu backend trả về trông thế nào. Nó KHÔNG chạy, không hiện lên màn hình;
// nó giúp VS Code gợi ý tên trường và gạch đỏ khi gõ sai.
// Cách dùng: api<GuestSession>('GET', '/guest/current') → kết quả có dạng GuestSession.
// Mỗi kiểu bên dưới ghi: là gì · API nào trả về (mã trong apps/backend/src/config/ui-catalog.json) · màn nào dùng.
// ============================================================================

// Kiểu dữ liệu theo phản hồi thật của backend (đã chạy thử 23/11), không theo mô tả cũ
// trong ui-catalog.json. Khi backend đổi, sửa ở đây trước.

// PHIÊN CỦA MÁY KHÁCH: máy này đang ngồi bàn nào, lượt ăn nào, còn được gọi món không.
// API: KH02 GET /guest/current · Dùng ở: EntryScreen.tsx (dòng 80), GuestProvider.tsx
export type GuestSession = {
  // bàn: mã nội bộ, mã bàn "B17", tên bàn "Bàn 17"
  table: { id: string; code: string; label: string };
  // máy khách: mã máy, tên khách "Lan", số điện thoại
  device: { id: string; guestName: string; phoneNumber: string };
  // lượt ăn buffet đang ngồi
  visit: {
    // mã lượt
    id: string;
    // 'open' = đang ăn, 'closed' = đã đóng
    status: 'open' | 'closed' | string;
    // gói đang dùng: 60 hoặc 90 phút
    currentPackageMinutes: number;
    // giờ mở lượt
    openedAt: string;
    // hạn chót gọi món (đồng hồ "Còn X phút" đếm tới giờ này)
    orderDeadline: string;
    // giờ đóng lượt; null nếu chưa đóng
    closedAt: string | null;
  };
  // giờ của máy chủ — để sửa lệch nếu đồng hồ điện thoại khách sai
  serverTime: string;
  // còn được gọi món không (hết giờ / đã chốt bill → false)
  canOrder: boolean;
  // bàn đã gửi yêu cầu thanh toán chưa
  requestedPayment: boolean;
  // giờ tin nhắn chat mới nhất — để hiện chấm "có tin mới"
  chatLastMessageAt: string | null;
  /** Chỉ có ở KH02 (GET /guest/current); sự kiện SSE `state` không gửi lại. */
  // mã chống giả mạo, gửi kèm mọi lệnh ghi của khách (gọi món, nhắn tin...)
  csrfToken?: string;
};

// MỘT MÓN TRONG THỰC ĐƠN KHÁCH
// API: KH03 GET /guest/current/menu · Dùng ở: thuc-don/MenuScreen.tsx
export type Dish = {
  // mã món
  id: string;
  // mã nhóm món và tên nhóm, ví dụ "Cơm cuộn (Maki & Rolls)"
  menuGroupId: string;
  groupName: string;
  // tên món, ví dụ "Cơm cuộn lươn nhật nướng"
  name: string;
  // mô tả (có thể không có) — hiện qua guestDescription() trong views/shared/format.ts
  description: string | null;
  // đơn vị "phần" và quy cách, ví dụ "4 viên"
  portionUnit: string;
  portionSpec: string;
  // phiên bản nội dung món (đổi khi quản lý sửa món)
  contentVersion: string;
  // còn món không (nhân viên bật/tắt ở màn Còn/hết)
  available: boolean;
  // món đang bán hay đã lưu trữ
  active: boolean;
  // thứ tự hiển thị trong nhóm
  sortOrder: number;
  // ảnh món; null nếu chưa có ảnh
  imageUrl: string | null;
};

// MỘT TRANG CỦA DANH SÁCH: các dòng + mã trang sau (null = hết trang). Xem models/fetch-all.ts
export type Page<T> = { items: T[]; nextCursor: string | null };

// KẾT QUẢ KHI GỬI ĐƠN THÀNH CÔNG: mã đơn, trạng thái, giờ nhận
// API: KH05 POST /guest/current/orders · Dùng ở: thuc-don/MenuScreen.tsx
export type OrderCreated = { id: string; status: string; receivedAt: string };

// 5 TRẠNG THÁI CỦA ĐƠN: chờ duyệt · đã duyệt · bị từ chối · đã hủy · hoàn tất
export type OrderStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'completed';

// MỘT MÓN TRONG MỘT ĐƠN (nằm trong Order.items)
export type OrderItem = {
  // mã dòng, mã món
  id: string;
  dishId: string;
  // tên món và quy cách tại lúc gọi (giữ nguyên dù sau này quản lý sửa món)
  dishNameSnapshot: string;
  portionSpecSnapshot: string;
  // số phần khách gọi
  requestedQuantity: number;
  /** 0 khi đơn còn chờ; nhân viên có thể nhận ít hơn số khách gọi. */
  approvedQuantity: number;
  /** Số phần đã mang ra bàn. */
  served: number;
  /** Số phần bị loại sau khi đã nhận (bếp hết món...). */
  excludedAfter: number;
  // ghi chú của khách cho món này
  note: string;
};

// MỘT ĐƠN GỌI MÓN CỦA BÀN
// API: KH04 GET /guest/current/orders · Dùng ở: don/OrdersScreen.tsx
export type Order = {
  // mã đơn
  id: string;
  // trạng thái (xem OrderStatus ở trên)
  status: OrderStatus;
  /** Phiên máy đã gọi đơn: so với session.device.id để biết đơn của mình. */
  creatorSessionId: string | null;
  // tên khách đã gọi đơn
  guestName: string | null;
  // ghi chú chung của đơn
  note: string;
  // giờ nhà hàng nhận đơn
  receivedAt: string;
  // giờ hủy và lý do hủy (nếu bị hủy)
  cancelledAt: string | null;
  cancellationReason: string | null;
  // các món trong đơn
  items: OrderItem[];
};
export type BillLine = {
  itemKind: 'package' | 'upgrade' | 'extension' | 'holiday_discount' | string;
  description: string;
  /** Tổng tiền của dòng (VND, dạng chuỗi), không nhân thêm số lượng. */
  amountVnd: string;
};
export type Payment = {
  id: string;
  method: 'cash' | 'bank_transfer';
  receivedAmountVnd: string;
  cashChangeVnd: string;
  appliedAmountVnd: string;
  actualReceivedAt: string;
};
export type Bill = {
  status: 'draft' | 'checkout' | 'paid' | string;
  items: BillLine[];
  /** Có khi chưa chốt. */
  total?: string;
  /** Có sau khi chốt. */
  totalDueVnd?: string;
  remainingVnd?: string;
  payments?: Payment[];
  overpaymentPendingVnd?: string;
};
export type PaymentRequest = { id: string; requestedAt: string; status: string } | null;
export type ChatMessage = {
  id: string;
  senderRole: 'guest' | 'staff' | string;
  senderName: string;
  text: string;
  sentAt: string;
};
export type Chat = { closed: boolean; messages: ChatMessage[] };
export type Entry = { table: { code: string; label: string }; entryState: 'open' | 'not_open' };
