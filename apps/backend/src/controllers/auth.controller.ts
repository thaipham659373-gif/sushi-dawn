// =============================================================================
// CONTROLLER · Đăng nhập / phiên / đăng xuất của nhân viên (XT01, XT03, XT05) và quản lý (XT02, XT04, XT06)
// -----------------------------------------------------------------------------
// Đăng nhập thành công: Model tạo phiên, Controller đặt token vào cookie HttpOnly (JS không đọc được)
// và trả về csrfToken để giao diện gửi kèm các lệnh ghi.
// =============================================================================
import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import * as AccountModel from '../models/account.model.js';
import type { UIContext } from '../models/shared/context.js';
import { camel } from '../utils/case.js';
import { cookieName } from '../utils/cookie.js';
import { check } from '../utils/errors.js';
import { csrf } from '../utils/signing.js';
import { schemas } from '../validators/schemas.js';
import { renderNoContent } from '../views/json.view.js';

const cookieOptions = () => ({
  httpOnly: true,
  secure: env.production,
  sameSite: (env.production ? 'none' : 'lax') as 'none' | 'lax',
  path: '/api/v1',
});

function login(target: 'staff' | 'manager') {
  return async (x: UIContext, _req: Request, res: Response) => {
    const account = await AccountModel.roleOf(x.db, String(x.body.username ?? ''));
    check(account?.role === target, 'Tên đăng nhập hoặc mật khẩu không hợp lệ', 401);
    const login = await AccountModel.login({ ...x, body: schemas.login.parse(x.body) });
    res.cookie(cookieName(target), login.token, {
      ...cookieOptions(),
      maxAge: env.sessionHours * 3600000,
    });
    return {
      account: camel(login.account),
      session: { expiresAt: new Date(Date.now() + env.sessionHours * 3600000).toISOString() },
      csrfToken: csrf(login.token),
    };
  };
}

async function session(x: UIContext) {
  const row = await AccountModel.sessionExpiry(x.db, x.actor.sessionId);
  return {
    account: await AccountModel.me(x),
    session: { expiresAt: row?.expires_at },
    csrfToken: csrf(x.sessionToken!),
  };
}

function logout(target: 'staff' | 'manager') {
  return async (x: UIContext, _req: Request, res: Response) => {
    await AccountModel.logout(x);
    res.clearCookie(cookieName(target), cookieOptions());
    renderNoContent(res);
  };
}

/** XT01 · Đăng nhập nhân viên. */
export const staffLogin = login('staff');
/** XT02 · Đăng nhập quản lý. */
export const managerLogin = login('manager');
/** XT03 · Phiên nhân viên hiện tại. */
export const staffSession = session;
/** XT04 · Phiên quản lý hiện tại. */
export const managerSession = session;
/** XT05 · Đăng xuất nhân viên. */
export const staffLogout = logout('staff');
/** XT06 · Đăng xuất quản lý. */
export const managerLogout = logout('manager');
