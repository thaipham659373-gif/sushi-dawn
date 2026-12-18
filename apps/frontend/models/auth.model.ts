// =============================================================================
// MODEL · Đăng nhập / đăng xuất nhân viên và quản lý.
// Hai vai trò dùng cùng một kiểu API, chỉ khác phần đầu đường dẫn: /auth/staff/… và /auth/manager/….
// Máy chủ giữ phiên bằng cookie httpOnly; csrfToken lấy từ session() dùng cho mọi lệnh ghi.
// =============================================================================
import { api, type ApiOptions } from '@/models/api';

/** Vai trò đăng nhập: nhân viên (chỉ trong mạng quán) hoặc quản lý (truy cập từ xa). */
export type Role = 'staff' | 'manager';

/** XT03 / XT04 · Ai đang đăng nhập + csrfToken. Chưa đăng nhập thì lỗi 401. */
export const session = <T = unknown>(role: Role, options?: ApiOptions) =>
  api<T>('GET', `/auth/${role}/session`, options);

/** XT01 / XT02 · Đăng nhập bằng tên + mật khẩu; thành công thì máy chủ đặt cookie phiên. */
export const login = (role: Role, username: string, password: string) =>
  api('POST', `/auth/${role}/sessions`, { body: { username, password } });

/** XT05 / XT06 · Đăng xuất (lệnh ghi nên cần csrf). */
export const logout = (role: Role, csrf?: string) => api('DELETE', `/auth/${role}/session`, { csrf });
