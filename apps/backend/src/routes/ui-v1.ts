import { menuImageVersion } from '../services/ui-common.js';
import {
  customerInformation,
  parseCustomer,
  verifyTable,
  verifyTurnstile,
} from '../services/customer.js';
import { digest, token } from '../utils/security.js';
import express from 'express';
import type { GuestWriteLimit } from '../middlewares/guest-rate-limit.js';
import multer from 'multer';
import sharp from 'sharp';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import catalog from '../config/ui-catalog.json' with { type: 'json' };
import { endpoints as legacy } from './catalog.js';
import type { Databases } from '../repositories/database.js';
import { one } from '../repositories/database.js';
import { env } from '../config/env.js';
import { authenticate } from '../middlewares/auth.js';
import { management } from '../services/management.js';
import { operations } from '../services/operations.js';
import { uiManagement } from '../services/ui-management.js';
import { uiOperations } from '../services/ui-operations.js';
import { visitChat } from '../services/visit-chat.js';
import { uiFinance } from '../services/ui-finance.js';
import { uiPrinting } from '../services/ui-printing.js';
import { uiPaper } from '../services/ui-paper.js';
import { csrf, camel, etag, match, commandResult } from '../services/ui-common.js';
import type { UIContext } from '../services/ui-common.js';
import { lockVisit, receipt } from '../services/context.js';
import { check } from '../utils/errors.js';
import { uiQuery, uid } from '../validators/ui.js';
import { schemas } from '../validators/schemas.js';
import { readEvidence } from '../services/storage.js';
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 5, fields: 20, fieldSize: 100000 },
}).fields([
  { name: 'file', maxCount: 1 },
  { name: 'proofImages', maxCount: 5 },
]);
const cookieName = (permission: string) =>
  permission === 'device' ? 'sd_guest' : permission === 'manager' ? 'sd_manager' : 'sd_staff';
function cookie(req: express.Request, name: string) {
  return req.headers.cookie
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(name + '='))
    ?.slice(name.length + 1);
}
async function image(buffer: Buffer, dish = false) {
  try {
    const pipeline = sharp(buffer, { limitInputPixels: 16_000_000, failOn: 'error' }).rotate();
    if (dish) pipeline.resize(400, 400, { fit: 'inside', withoutEnlargement: true });
    return await pipeline.webp({ quality: dish ? 80 : 85 }).toBuffer();
  } catch {
    check(false, 'Tệp không phải ảnh hợp lệ hoặc ảnh quá lớn', 415);
  }
}
async function multipart(req: express.Request, res: express.Response) {
  await new Promise<void>((resolve, reject) =>
    upload(req, res, (e) => (e ? reject(e) : resolve())),
  );
  let b = req.body?.metadata ? JSON.parse(req.body.metadata) : (req.body ?? {});
  for (const key of [
    'expectedCheckoutRevision',
    'expectedCorrectionNo',
    'cashChangeAfterVnd',
    'bankFundsVerified',
  ])
    if (
      typeof b[key] === 'string' &&
      ['expectedCheckoutRevision', 'expectedCorrectionNo', 'bankFundsVerified'].includes(key)
    )
      b[key] = JSON.parse(b[key]);
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  const proofs = files?.proofImages ?? [];
  const images = [];
  for (const file of proofs)
    images.push({ mediaType: 'image/webp', base64: (await image(file.buffer)).toString('base64') });
  if (images.length) {
    b.evidence = images[0];
    b.evidenceList = images.slice(1);
  }
  return { body: b, file: files?.file?.[0] };
}
export function uiRouter(db: Databases, checkGuestWrite: GuestWriteLimit) {
  const router = express.Router();
  router.get('/public/menu-images/:dishId', async (req, res) => {
    const dish = await one(
      db.management,
      'SELECT khoa_luu_tru_anh FROM buffet.mon_an WHERE ma_id=$1 AND dang_hoat_dong',
      [uid.parse(req.params.dishId)],
    );
    check(dish?.image_storage_key, 'Không có ảnh', 404);
    const bytes = await readEvidence(dish.image_storage_key);
    res
      .set({
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Cache-Control':
          req.query.v === menuImageVersion(dish.image_storage_key)
            ? 'public, max-age=31536000, immutable'
            : 'no-cache',
      })
      .type('image/webp')
      .send(bytes);
  });
  for (const endpoint of catalog.endpoints) {
    const method = endpoint.method.toLowerCase() as 'get' | 'post' | 'patch' | 'put' | 'delete',
      path = endpoint.path.replace('/api/v1', '').replace(/\{([^}]+)\}/g, ':$1');
    const collides = legacy.some(
      (e) =>
        e.method === method && e.path.replace(/:[^/]+/g, ':id') === path.replace(/:[^/]+/g, ':id'),
    );
    router[method](path, async (req, res, next) => {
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
        const account = await one(
          db.management,
          'SELECT vai_tro FROM buffet.tai_khoan WHERE ten_dang_nhap=$1',
          [String(body.username ?? '').toLowerCase()],
        );
        check(account?.role === target, 'Tên đăng nhập hoặc mật khẩu không hợp lệ', 401);
        const login = await management('login', { ...x, body: schemas.login.parse(body) });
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
        const session = await one(
          db.management,
          'SELECT het_han_luc FROM buffet.phien_dang_nhap WHERE ma_id=$1',
          [actor.sessionId],
        );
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
        check(
          !('activationCode' in Object(body)) && !('visitQr' in Object(body)),
          'Use the fixed table QR',
          422,
        );
        const table = await one(
          db.operations,
          'SELECT ma_id FROM buffet.ban_an WHERE ma=$1 AND dang_hoat_dong',
          [typeof body.tableCode === 'string' ? body.tableCode.slice(0, 81) : null],
        );
        verifyTable(table, body.tableKey);
        const customer = parseCustomer(customerInformation, body);
        await verifyTurnstile(body.turnstileToken, req.ip);
        const activation = await db.operations.transaction(async (c) => {
          const visit = await one(
            c,
            "SELECT ma_id FROM buffet.luot_buffet WHERE ban_an_id=$1 AND trang_thai='open' FOR UPDATE",
            [table!.id],
          );
          check(visit, 'Table is not open', 409, 'TABLE_NOT_OPEN');
          const existing = cookie(req, 'sd_guest');
          if (existing) {
            const session = await one(
              c,
              'SELECT ma_id, luot_buffet_id FROM buffet.phien_thiet_bi WHERE ma_bam_token=$1 AND luot_buffet_id=$2 AND thu_hoi_luc IS NULL AND ten_khach IS NOT NULL AND so_dien_thoai IS NOT NULL',
              [digest(existing), visit.id],
            );
            if (session) return { id: session!.id, visit_id: session!.visit_id, token: existing };
          }
          const raw = token();
          const session = await one(
            c,
            'INSERT INTO buffet.phien_thiet_bi(luot_buffet_id,ma_bam_token,ten_khach,so_dien_thoai) VALUES($1,$2,$3,$4) RETURNING ma_id,luot_buffet_id',
            [visit.id, digest(raw), customer.guestName, customer.phoneNumber],
          );
          return { id: session!.id, visit_id: session!.visit_id, token: raw };
        });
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
        ['KH08', 'NV31', 'NV32', 'NV33', 'NV34', 'NV35', 'NV36', 'NV37', 'NV38', 'NV39'].includes(
          id,
        )
      )
        result = await uiFinance(id, x);
      else if (['NV40', 'QL10'].includes(id)) {
        const item = await one(db.finance, 'SELECT * FROM buffet.tep_chung_tu WHERE ma_id=$1', [
          params.attachmentId,
        ]);
        check(item, 'Không thấy chứng từ', 404);
        res.type(item.media_type).send(await readEvidence(item.private_storage_key));
        return;
      } else if (id === 'QL18' || id === 'QL19') {
        check(id === 'QL19' || file, 'Cần file ảnh', 422);
        const bytes = file ? await image(file.buffer, true) : null;
        const key = bytes ? randomUUID() : null;
        if (bytes) {
          await mkdir(env.storage, { recursive: true });
          await writeFile(join(env.storage, key!), bytes, { flag: 'wx', mode: 0o600 });
        }
        result = await db.management.transaction((c) =>
          receipt(
            c,
            {
              ...x,
              body: { sha256: bytes ? digest(bytes.toString('base64')).toString('hex') : null },
            },
            'ui:' + id,
            async () => {
              const dish = await one(c, 'SELECT * FROM buffet.mon_an WHERE ma_id=$1 FOR UPDATE', [
                params.dishId,
              ]);
              check(dish, 'Không thấy món', 404);
              match(x, dish);
              const row = await one(
                c,
                'UPDATE buffet.mon_an SET khoa_luu_tru_anh=$2,phien_ban_noi_dung=phien_ban_noi_dung+1,cap_nhat_luc=clock_timestamp(),nguoi_cap_nhat_id=$3 WHERE ma_id=$1 RETURNING *',
                [params.dishId, key, actor.id],
              );
              return { dish: row, etag: etag(row) };
            },
          ),
        );
      } else if (id.startsWith('IN') || /^NV4[1-4]$/.test(id)) result = await uiPrinting(id, x);
      else if (id === 'NV45' || id === 'NV46') result = await uiPaper(id, x);
      else if (id === 'HT03' || id === 'HT04' || id === 'HT05')
        result = await commandResult(x, String(query.operation ?? ''), params.requestKey!);
      else if (id === 'HT01' || id === 'HT02') {
        res.status(200).set({
          'Content-Type': 'text/event-stream',
          'X-Accel-Buffering': 'no',
          Connection: 'keep-alive',
          'Cache-Control': 'no-store',
        });
        res.flushHeaders();
        res.write('retry: 3000\nevent: reset\ndata: {"durableReplay":false}\n\n');
        const heartbeat = setInterval(() => {
          if (!res.destroyed && !res.writableEnded) res.write(': ping\n\n');
        }, env.sseHeartbeatMs);
        let last = '',
          busy = false;
        const timer = setInterval(async () => {
          if (busy) return;
          busy = true;
          try {
            await authenticate(db, req, permission);
            const data =
              id === 'HT01' ? await uiOperations('KH02', x) : await uiOperations('NV01', x);
            const { serverTime, ...state } = data;
            const encoded = JSON.stringify(camel(state));
            if (!res.destroyed && !res.writableEnded && encoded !== last) {
              res.write('event: state\ndata: ' + JSON.stringify(camel(data)) + '\n\n');
              last = encoded;
            }
          } catch {
            clearInterval(timer);
            clearInterval(heartbeat);
            if (!res.destroyed && !res.writableEnded) res.end('event: session-ended\ndata: {}\n\n');
          } finally {
            busy = false;
          }
        }, 2000);
        res.once('close', () => {
          clearInterval(timer);
          clearInterval(heartbeat);
        });
        return;
      } else result = await uiOperations(id, x);
      if (id === 'KH02') result.csrfToken = csrf(raw!);
      const payload = camel(result);
      if (payload?.etag) res.setHeader('ETag', payload.etag);
      res.status(endpoint.successStatus).json({
        data: payload,
        meta: { requestId: res.locals.requestId, serverTime: new Date().toISOString() },
      });
    });
  }
  return router;
}
