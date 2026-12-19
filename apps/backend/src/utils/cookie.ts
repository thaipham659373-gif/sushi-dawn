// =============================================================================
// TIỆN ÍCH · Cookie phiên đăng nhập
// -----------------------------------------------------------------------------
// Mỗi vai trò có cookie HttpOnly riêng: sd_guest (máy khách), sd_staff (nhân viên),
// sd_manager (quản lý). Middleware đọc cookie để xác thực; Controller đặt / xóa cookie
// khi đăng nhập, đăng xuất, kích hoạt máy khách.
// =============================================================================
import type { Request } from 'express';

/** Tên cookie phiên theo vai trò. */
export const cookieName = (permission: string) =>
  permission === 'device' ? 'sd_guest' : permission === 'manager' ? 'sd_manager' : 'sd_staff';

/** Đọc một cookie từ header Cookie. */
export function cookie(req: Request, name: string) {
  return req.headers.cookie
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(name + '='))
    ?.slice(name.length + 1);
}
