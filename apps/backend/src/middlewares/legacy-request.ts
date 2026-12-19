// =============================================================================
// MIDDLEWARE · Chuẩn bị một yêu cầu của API cũ (Bearer token) trước khi tới Controller
// -----------------------------------------------------------------------------
// Theo thứ tự:
//  1. Xác thực Bearer token đúng quyền của endpoint (middlewares/auth.ts -> Model)
//  2. Giới hạn tốc độ ghi của máy khách
//  3. Kiểm tra tham số đường dẫn (UUID), body theo schema, tham số trang (limit/offset)
//  4. Lệnh ghi phải có Idempotency-Key (trừ login / logout / dispatch)
//  5. Gói tất cả thành "ngữ cảnh" (Context) đặt ở res.locals.ctx cho Controller dùng
// =============================================================================
import type express from 'express';
import type { Endpoint } from '../config/legacy-catalog.js';
import type { Databases } from '../models/db.js';
import type { Context } from '../models/shared/context.js';
import { check } from '../utils/errors.js';
import { listQuery, schemas, uuid } from '../validators/schemas.js';
import { authenticate } from './auth.js';
import type { GuestWriteLimit } from './guest-rate-limit.js';

export function legacyRequest(
  db: Databases,
  e: Endpoint,
  checkGuestWrite: GuestWriteLimit,
): express.RequestHandler {
  return async (req, res, next) => {
    const actor = await authenticate(db, req, e.permission);
    if (e.method !== 'get' && actor.kind === 'device') await checkGuestWrite(req, res, actor);
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.params)) params[k] = uuid.parse(v);
    const body = schemas[e.schema].parse(req.body ?? {});
    const query = { ...listQuery.parse(req.query), clientIp: req.ip };
    const key = req.header('Idempotency-Key');
    if (key) uuid.parse(key);
    if (e.method !== 'get' && !['login', 'logout', 'dispatch'].includes(e.action))
      check(key, 'Thiếu Idempotency-Key UUID', 400, 'IDEMPOTENCY_REQUIRED');
    const x: Context = { db, actor, params, body, query, key };
    res.locals.ctx = x;
    next();
  };
}
