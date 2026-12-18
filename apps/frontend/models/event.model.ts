// =============================================================================
// MODEL · Luồng sự kiện trực tiếp (SSE) từ backend.
// Trình duyệt giữ một kết nối mở; mỗi khi dữ liệu đổi, backend gửi sự kiện `state`.
// Controller (GuestProvider / StaffProvider) lắng nghe và cập nhật màn hình.
// =============================================================================

/** HT01 · Luồng của máy khách: lượt ăn đổi (gọi món, hết giờ, chốt bill…) thì nhận `state` mới. */
export const guestEvents = () => new EventSource('/api/v1/guest/events');

/** HT02 · Luồng của nhân viên: danh sách bàn đổi thì nhận `state` mới (mỗi trang 100 bàn). */
export const staffEvents = () => new EventSource('/api/v1/staff/events?limit=100');
