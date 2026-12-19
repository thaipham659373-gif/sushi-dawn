// =============================================================================
// TIỆN ÍCH · Ký HMAC bằng khóa bí mật của máy chủ
// -----------------------------------------------------------------------------
// Dùng cho mã CSRF (gắn với token phiên) và con trỏ phân trang (không cho sửa tay).
// =============================================================================
import { createHmac } from 'node:crypto';

export const sign = (s: string) =>
  createHmac('sha256', process.env.RECEIPT_ENCRYPTION_KEY!).update(s).digest('base64url');

/** Mã CSRF gắn với token phiên (cookie HttpOnly). Trình duyệt gửi lại qua header X-CSRF-Token. */
export const csrf = (raw: string) => sign('csrf:' + raw);
