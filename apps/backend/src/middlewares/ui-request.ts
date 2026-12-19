// =============================================================================
// MIDDLEWARE · Chuẩn bị một yêu cầu của API giao diện (ui-v1) trước khi tới Controller
// -----------------------------------------------------------------------------
// Theo thứ tự:
//  1. Lấy token phiên từ cookie đúng vai trò (sd_guest / sd_staff / sd_manager)
//  2. Xác thực người gọi (middlewares/auth.ts -> Model)
//  3. Chặn giả mạo: Origin phải đúng; lệnh ghi bằng cookie phải kèm X-CSRF-Token đúng
//  4. Giới hạn tốc độ ghi của máy khách
//  5. Kiểm tra tham số đường dẫn (UUID), Idempotency-Key, đọc multipart nếu có
//  6. Gói tất cả thành "ngữ cảnh" (UIContext) đặt ở res.locals.ctx cho Controller dùng
// =============================================================================
import type express from 'express';
import { env } from '../config/env.js';
import type { Databases } from '../models/db.js';
import type { UIContext } from '../models/shared/context.js';
import { cookie, cookieName } from '../utils/cookie.js';
import { check } from '../utils/errors.js';
import { csrf } from '../utils/signing.js';
import { uiQuery, uid } from '../validators/ui.js';
import { authenticate } from './auth.js';
import type { GuestWriteLimit } from './guest-rate-limit.js';
import { multipart } from './upload.js';

export type UiEndpoint = {
  id: string;
  method: string;
  path: string;
  auth: string;
  successStatus: number;
};

export const CHAT_IDS = ['KH14', 'KH15', 'NV47', 'NV48'];

/** Quyền yêu cầu của endpoint theo bảng ui-catalog. */
export const permissionOf = (e: UiEndpoint) =>
  e.auth === 'guest_device' ? 'device' : e.auth === 'print_agent' ? 'agent' : e.auth;

export function uiRequest(
  db: Databases,
  endpoint: UiEndpoint,
  checkGuestWrite: GuestWriteLimit,
  collidesWithLegacy: boolean,
): express.RequestHandler {
  const method = endpoint.method.toLowerCase();
  const id = endpoint.id;
  const permission = permissionOf(endpoint);
  return async (req, res, next) => {
    try {
      // Public login/activation must not inherit an unrelated or expired session cookie.
      const roleCookie = permission === 'public' ? undefined : cookie(req, cookieName(permission));
      const staffCookie = id === 'QL32' ? cookie(req, cookieName('staff')) : undefined;
      // Trùng đường dẫn với API cũ mà không có cookie / header ui-v1 -> nhường cho API cũ.
      if (collidesWithLegacy && !roleCookie && req.header('X-API-Contract') !== 'ui-v1')
        return next('route');
      const originalAuth = req.headers.authorization;
      const raw = originalAuth?.replace(/^Bearer /, '') ?? roleCookie ?? staffCookie;
      if (!originalAuth && raw) req.headers.authorization = 'Bearer ' + raw;
      res.locals.uiContract = true;
      const actor = await authenticate(db, req, permission);
      if (method !== 'get' && permission === 'public')
        check(
          env.origins.includes(req.header('Origin') ?? ''),
          'Origin không hợp lệ',
          403,
          'CSRF_ORIGIN',
        );
      if (method !== 'get' && roleCookie && !originalAuth) {
        check(
          env.origins.includes(req.header('Origin') ?? ''),
          'Origin không hợp lệ',
          403,
          'CSRF_ORIGIN',
        );
        check(
          req.header('X-CSRF-Token') === csrf(raw!),
          'CSRF token không hợp lệ',
          403,
          'CSRF_TOKEN',
        );
      }
      const chat = CHAT_IDS.includes(id);
      if (method !== 'get' && actor.kind === 'device' && !chat)
        await checkGuestWrite(req, res, actor);
      const params: Record<string, string> = {};
      for (const [k, v] of Object.entries(req.params))
        params[k] = k === 'tableCode' ? String(v).slice(0, 80) : uid.parse(v);
      const key = req.header('Idempotency-Key');
      if (key) uid.parse(key);
      if (
        method !== 'get' &&
        !chat &&
        !['XT01', 'XT02', 'XT05', 'XT06', 'KH01', 'NV08', 'NV45'].includes(id)
      )
        check(key, 'Cần Idempotency-Key UUID', 400, 'IDEMPOTENCY_REQUIRED');
      if (chat && method === 'post')
        check(req.is('application/json'), 'Tin nhắn phải được gửi dưới dạng JSON.', 415);
      let body = req.body ?? {},
        file: Express.Multer.File | undefined;
      if (req.is('multipart/form-data')) ({ body, file } = await multipart(req, res));
      const headers: Record<string, string | undefined> = {
        'if-match': req.header('If-Match'),
        'if-none-match': req.header('If-None-Match'),
      };
      const query = uiQuery.parse(req.query);
      const x: UIContext = {
        db,
        actor,
        body,
        params,
        query: { ...query, clientIp: req.ip },
        key,
        headers,
        sessionToken: raw,
      };
      res.locals.ctx = x;
      res.locals.file = file;
      // Luồng sự kiện (SSE) cần kiểm tra lại phiên mỗi 2 giây mà không phải gọi lại middleware.
      res.locals.reauth = () => authenticate(db, req, permission);
      next();
    } catch (error) {
      next(error);
    }
  };
}
