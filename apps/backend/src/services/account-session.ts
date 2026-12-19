/**
 * GHI CHÚ ĐỌC MÃ — src/services/account-session.ts
 * Vai trò: Xử lý phiên đăng nhập nhân viên/quản lý cho UI.
 * Luồng: Kiểm tra vai trò của tài khoản → gọi nghiệp vụ đăng nhập hoặc đọc hạn phiên → trả kết quả để controller đặt cookie.
 * Điểm đọc: loginAccount, accountSession.
 */
import type { UIContext } from '../models/context.js';
import * as queries from '../repositories/account-session.repository.js';
import { check } from '../utils/errors.js';
import { schemas } from '../validators/schemas.js';
import { management } from './management.js';
export async function loginAccount(x: UIContext, target: 'staff' | 'manager') {
  const { db, body } = x;
  const account = await queries.findTaiKhoanForLoginAccount(db.management, [
    String(body.username ?? '').toLowerCase(),
  ]);
  check(account?.role === target, 'Tên đăng nhập hoặc mật khẩu không hợp lệ', 401);
  const login = await management('login', { ...x, body: schemas.login.parse(body) });

  return login;
}
export async function accountSession(x: UIContext) {
  const { db, actor } = x;
  const session = await queries.findPhienDangNhapForAccountSession(db.management, [
    actor.sessionId,
  ]);

  return session;
}
