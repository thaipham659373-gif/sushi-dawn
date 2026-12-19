/**
 * GHI CHÚ ĐỌC MÃ — src/controllers/ui.controller.ts
 * Vai trò: Điều phối yêu cầu HTTP của khách, nhân viên và quản lý.
 * Luồng: Chọn hợp đồng UI → lấy phiên và kiểm tra CSRF/quyền → đọc JSON hoặc multipart → gọi service theo ID endpoint → trả cookie, JSON, ảnh hoặc SSE.
 * Điểm đọc: uiController.
 */
import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { authenticate } from '../middlewares/auth.js';
import type { GuestWriteLimit } from '../middlewares/guest-rate-limit.js';
import { multipart } from '../middlewares/multipart.js';
import { cookie, cookieName } from '../middlewares/session-cookie.js';
import type { UIContext } from '../models/context.js';
import type { Databases } from '../models/database.js';
import type { HttpMethod, UIEndpoint } from '../models/endpoint.js';
import { accountSession, loginAccount } from '../services/account-session.js';
import { activateGuest } from '../services/guest-session.js';
import { management } from '../services/management.js';
import { updateMenuImage } from '../services/media.js';
import { attachment } from '../services/system.js';
import { camel, commandResult, csrf } from '../services/ui-common.js';
import { uiFinance } from '../services/ui-finance.js';
import { uiManagement } from '../services/ui-management.js';
import { uiOperations } from '../services/ui-operations.js';
import { uiPaper } from '../services/ui-paper.js';
import { uiPrinting } from '../services/ui-printing.js';
import { visitChat } from '../services/visit-chat.js';
import { check } from '../utils/errors.js';
import { uiQuery, uid } from '../validators/ui.js';
import { sendUiJson } from '../views/json.js';
import { eventsController } from './events.controller.js';
export function uiController(
  db: Databases,
  endpoint: UIEndpoint,
  method: HttpMethod,
  collides: boolean,
  checkGuestWrite: GuestWriteLimit,
): RequestHandler {
  return async (req, res, next) => {
    const id = endpoint.id,
      permission =
        endpoint.auth === 'guest_device'
          ? 'device'
          : endpoint.auth === 'print_agent'
            ? 'agent'
            : endpoint.auth;
    // Public login/activation must not inherit an unrelated or expired session cookie.
    const roleCookie = permission === 'public' ? undefined : cookie(req, cookieName(permission));
    const staffCookie = id === 'QL32' ? cookie(req, cookieName('staff')) : undefined;
    if (collides && !roleCookie && req.header('X-API-Contract') !== 'ui-v1') return next();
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
    const chat = ['KH14', 'KH15', 'NV47', 'NV48'].includes(id);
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
    };
    let result: any;
    if (chat) {
      result = await visitChat(x, method === 'post');
    } else if (id === 'XT01' || id === 'XT02') {
      const target = id === 'XT01' ? 'staff' : 'manager';
      const login = await loginAccount(x, target);
      const name = cookieName(target);
      res.cookie(name, login.token, {
        httpOnly: true,
        secure: env.production,
        sameSite: env.production ? 'none' : 'lax',
        path: '/api/v1',
        maxAge: env.sessionHours * 3600000,
      });
      result = {
        account: camel(login.account),
        session: { expiresAt: new Date(Date.now() + env.sessionHours * 3600000).toISOString() },
        csrfToken: csrf(login.token),
      };
    } else if (id === 'XT03' || id === 'XT04') {
      const session = await accountSession(x);
      result = {
        account: await management('me', x),
        session: { expiresAt: session?.expires_at },
        csrfToken: csrf(raw!),
      };
    } else if (id === 'XT05' || id === 'XT06') {
      await management('logout', x);
      res.clearCookie(cookieName(permission), {
        path: '/api/v1',
        httpOnly: true,
        sameSite: env.production ? 'none' : 'lax',
        secure: env.production,
      });
      res.status(204).end();
      return;
    } else if (id === 'KH01') {
      const activation = await activateGuest(x, cookie(req, 'sd_guest'));
      res.cookie('sd_guest', activation.token, {
        httpOnly: true,
        secure: env.production,
        sameSite: env.production ? 'none' : 'lax',
        path: '/api/v1',
        maxAge: 7 * 24 * 3600000,
      });
      const current = await uiOperations('KH02', {
        ...x,
        actor: { kind: 'device', id: activation.id, visitId: activation.visit_id },
      });
      result = {
        device: current.device,
        visit: current.visit,
        permissions: {
          canView: true,
          canOrder: current.canOrder,
          canRequestAssistance: !current.requestedPayment,
        },
        csrfToken: csrf(activation.token),
      };
    } else if (
      ['KH03', 'CC01', 'NV22', 'NV23'].includes(id) ||
      (id.startsWith('QL') && !['QL09', 'QL10', 'QL18', 'QL19', 'QL31', 'QL32'].includes(id))
    )
      result = await uiManagement(id, x);
    else if (
      ['KH08', 'NV31', 'NV32', 'NV33', 'NV34', 'NV35', 'NV36', 'NV37', 'NV38', 'NV39'].includes(id)
    )
      result = await uiFinance(id, x);
    else if (['NV40', 'QL10'].includes(id)) {
      const item = await attachment(db, params.attachmentId!);
      res.type(item.mediaType).send(item.bytes);
      return;
    } else if (id === 'QL18' || id === 'QL19') {
      result = await updateMenuImage(id, x, file);
    } else if (id.startsWith('IN') || /^NV4[1-4]$/.test(id)) result = await uiPrinting(id, x);
    else if (id === 'NV45' || id === 'NV46') result = await uiPaper(id, x);
    else if (id === 'HT03' || id === 'HT04' || id === 'HT05')
      result = await commandResult(x, String(query.operation ?? ''), params.requestKey!);
    else if (id === 'HT01' || id === 'HT02') {
      eventsController(req, res, x, id, permission);
      return;
    } else result = await uiOperations(id, x);
    if (id === 'KH02') result.csrfToken = csrf(raw!);
    sendUiJson(res, result, endpoint.successStatus);
  };
}
