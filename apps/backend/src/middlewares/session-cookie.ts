/**
 * GHI CHÚ ĐỌC MÃ — src/middlewares/session-cookie.ts
 * Vai trò: Chọn và đọc cookie phiên theo vai trò.
 * Luồng: Nhận loại người dùng → chọn tên cookie → tìm giá trị trong header Cookie → trả token nếu có.
 * Điểm đọc: cookieName, cookie.
 */
import type express from 'express';
export const cookieName = (permission: string) =>
  permission === 'device' ? 'sd_guest' : permission === 'manager' ? 'sd_manager' : 'sd_staff';
export function cookie(req: express.Request, name: string) {
  return req.headers.cookie
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(name + '='))
    ?.slice(name.length + 1);
}
