import { openapi } from './utils/openapi.js';
import { uiRouter } from './routes/ui-v1.js';
import { uiOpenapi } from './utils/ui-openapi.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import type { Databases } from './repositories/database.js';
import { one } from './repositories/database.js';
import { endpoints } from './routes/catalog.js';
import { schemas, uuid, listQuery } from './validators/schemas.js';
import { authenticate, staffNetwork } from './middlewares/auth.js';
import { cloudflareClientIp } from './middlewares/cloudflare-ip.js';
import { guestWriteLimit } from './middlewares/guest-rate-limit.js';
import { errorHandler } from './middlewares/error.js';
import { execute } from './controllers/api.js';
import { env } from './config/env.js';
import { ApiError, check } from './utils/errors.js';
import { readEvidence } from './services/storage.js';
export function createApp(db: Databases) {
  const app = express();
  const checkGuestWrite = guestWriteLimit();
  app.disable('x-powered-by');
  const cloudflareMode = env.cloudflareProxies.length > 0;
  app.set('trust proxy', !cloudflareMode && env.proxies.length ? env.proxies : false);
  const ipLimitOptions = cloudflareMode
    ? { keyGenerator: (req: express.Request) => ipKeyGenerator(req.ip!) }
    : {};
  app.use(helmet());
  app.use(
    cors({
      origin: env.origins,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      credentials: true,
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'Idempotency-Key',
        'X-CSRF-Token',
        'X-API-Contract',
        'If-Match',
        'If-None-Match',
      ],
      exposedHeaders: ['ETag', 'X-Request-Id'],
    }),
  );
  app.use((req, res, next) => {
    res.locals.requestId = randomUUID();
    res.setHeader('X-Request-Id', res.locals.requestId);
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  if (cloudflareMode) app.use(cloudflareClientIp(env.cloudflareProxies));
  app.use(
    rateLimit({
      ...ipLimitOptions,
      windowMs: 60_000,
      limit: 300,
      skip: (req) => req.method === 'GET' && req.path.startsWith('/api/v1/public/menu-images/'),
      standardHeaders: 'draft-8',
      legacyHeaders: false,
    }),
  );
  // Ảnh món không tính vào 300/phút, nhưng request lỗi (id sai, 404) vẫn bị giới hạn
  // để không ai gọi vô hạn vào database qua đường này.
  app.use(
    '/api/v1/public/menu-images',
    rateLimit({
      ...ipLimitOptions,
      windowMs: 60_000,
      limit: 60,
      skipSuccessfulRequests: true,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
    }),
  );
  app.use(
    ['/api/v1/auth/login', '/api/v1/auth/staff/sessions', '/api/v1/auth/manager/sessions'],
    rateLimit({
      ...ipLimitOptions,
      windowMs: 15 * 60_000,
      limit: 20,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
    }),
  );
  app.use(express.json({ limit: '8mb' }));
  app.post(
    '/api/v1/guest/activations',
    rateLimit({
      keyGenerator: (req) =>
        ipKeyGenerator(req.ip ?? req.socket.remoteAddress ?? '') +
        ':' +
        (typeof req.body?.tableCode === 'string'
          ? req.body.tableCode.trim().toUpperCase().slice(0, 20)
          : ''),
      skipSuccessfulRequests: true,
      skip: (req) => staffNetwork(req.ip ?? ''),
      windowMs: 15 * 60_000,
      limit: 20,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
    }),
  );
  app.get('/api/v1/openapi.json', (_req, res) => res.json(openapi()));
  app.get('/api/v1/ui-openapi.json', (_req, res) => res.json(uiOpenapi()));
  app.use('/api/v1', uiRouter(db, checkGuestWrite));
  for (const e of endpoints)
    app[e.method]('/api/v1' + e.path, async (req, res) => {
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
          await Promise.all(Object.values(db).map((c) => c.query('SELECT 1')));
        } catch {
          throw new ApiError(503, 'NOT_READY', 'Một hoặc nhiều database chưa sẵn sàng');
        }
        res.json({ data: { status: 'ready' } });
        return;
      }
      if (e.action === 'attachment') {
        const item = await one(db.finance, 'SELECT * FROM buffet.tep_chung_tu WHERE ma_id=$1', [
          params.attachmentId,
        ]);
        check(item, 'Không thấy chứng từ', 404);
        res.type(item.media_type).send(await readEvidence(item.private_storage_key));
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
        .json({ data: result ?? null, requestId: res.locals.requestId });
    });
  app.use((_req, _res, next) => next(new ApiError(404, 'NOT_FOUND', 'Endpoint không tồn tại')));
  app.use(errorHandler);
  return app;
}
