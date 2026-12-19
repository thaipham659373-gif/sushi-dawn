// ============================================================================
// models/uuid.ts — TẠO MÃ NGẪU NHIÊN KHÔNG TRÙNG (UUID)
// ----------------------------------------------------------------------------
// Ví dụ kết quả: "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90"
// Dùng làm mã chống ghi trùng (Idempotency-Key) trong models/api.ts, use-command.ts,
// use-manager-command.ts, và một số màn gửi lệnh (MenuScreen, BillScreen, OpenVisitScreen...).
// ============================================================================

// crypto.randomUUID chỉ có trên https hoặc localhost. Khi thử bằng điện thoại qua
// http://192.168.x.x:3000 nó không tồn tại, nên tự tạo UUID v4 từ getRandomValues.
export function uuid(): string {
  // trình duyệt có sẵn hàm tạo UUID → dùng luôn
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // không có → tự làm: lấy 16 byte ngẫu nhiên
  const b = crypto.getRandomValues(new Uint8Array(16));
  // chỉnh 2 byte theo chuẩn UUID phiên bản 4 (để mã đúng định dạng chuẩn)
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  // đổi 16 byte thành 32 ký tự hệ 16 (0-9, a-f)
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  // chèn dấu gạch theo khuôn 8-4-4-4-12 ký tự
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
