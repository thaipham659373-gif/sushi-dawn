/**
 * GHI CHÚ ĐỌC MÃ — src/controllers/legacy.controller.ts
 * Vai trò: Xử lý HTTP theo hợp đồng API cũ.
 * Luồng: Xác thực → kiểm tra params/body/key → xử lý health/chứng từ hoặc gọi service legacy → trả status và JSON.
 * Điểm đọc: legacyController.
 */
import type { RequestHandler } from 'express';
import { authenticate } from '../middlewares/auth.js';
import type { GuestWriteLimit } from '../middlewares/guest-rate-limit.js';
import type { Databases } from '../models/database.js';
import type { Endpoint } from '../models/endpoint.js';
import { execute } from '../services/legacy.js';
import { attachment, readiness } from '../services/system.js';
import { ApiError, check } from '../utils/errors.js';
import { listQuery, schemas, uuid } from '../validators/schemas.js';
import { legacyJson } from '../views/json.js';
export function legacyController(
  db: Databases,
  e: Endpoint,
  checkGuestWrite: GuestWriteLimit,
): RequestHandler {
  return async (req, res) => {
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
    const x = { db, actor, params, body, query, key };
    if (e.action === 'live') {
      res.json({ data: { status: 'ok' }, requestId: res.locals.requestId });
      return;
    }
    if (e.action === 'ready') {
      try {
        await readiness(db);
      } catch {
        throw new ApiError(503, 'NOT_READY', 'Một hoặc nhiều database chưa sẵn sàng');
      }
      res.json({ data: { status: 'ready' } });
      return;
    }
    if (e.action === 'attachment') {
      const item = await attachment(db, params.attachmentId!);
      res.type(item.mediaType).send(item.bytes);
      return;
    }
    const result = await execute(e, x);
    res
      .status(
        e.method === 'post' &&
          [
            'createAccount',
            'createGroup',
            'createDish',
            'createPolicy',
            'createTable',
            'openVisit',
            'createOrder',
            'createBank',
            'createPrinter',
            'createAgent',
          ].includes(e.action)
          ? 201
          : 200,
      )
      .json(legacyJson(result, res.locals.requestId));
  };
}
