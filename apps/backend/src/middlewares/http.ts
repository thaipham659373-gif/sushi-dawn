// =============================================================================
// MIDDLEWARE · Lớp bảo vệ HTTP chung cho mọi yêu cầu (chạy trước routes)
// -----------------------------------------------------------------------------
// Theo thứ tự:
//  1. Ẩn X-Powered-By, chọn cách lấy IP thật (proxy thường hoặc Cloudflare)
//  2. helmet (header bảo mật) + CORS chỉ cho các Origin trong cấu hình
//  3. Gắn X-Request-Id cho từng yêu cầu, cấm lưu đệm (Cache-Control: no-store)
//  4. Giới hạn tốc độ: 300 yêu cầu/phút/IP; ảnh món riêng; đăng nhập 20 lần/15 phút
//  5. Đọc JSON (tối đa 8 MB); giới hạn số lần quét QR sai của một bàn
// Không có nghiệp vụ gọi món / thanh toán ở đây.
// =============================================================================
import cors from 'cors';
import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { staffNetwork } from '../utils/network.js';
import { cloudflareClientIp } from './cloudflare-ip.js';

export function configureHttp(app: express.Express) {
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
}
