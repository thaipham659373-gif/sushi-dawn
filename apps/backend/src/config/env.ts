// =============================================================================
// CẤU HÌNH · Đọc và kiểm tra cấu hình chạy từ biến môi trường (.env)
// -----------------------------------------------------------------------------
// Luồng: nạp cấu hình -> chuyển giá trị sang kiểu cần dùng -> xuất env -> validateRuntimeConfig
// kiểm tra điều kiện khi khởi động.
// Lưu ý: không ghi mật khẩu thật vào file này; cấu hình bí mật nằm ngoài mã nguồn.
// =============================================================================
import ipaddr from 'ipaddr.js';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
for (const p of [resolve('../../.env'), resolve('.env')])
  if (existsSync(p)) {
    loadEnvFile(p);
    break;
  }
export const env = {
  sseHeartbeatMs: Number(process.env.SSE_HEARTBEAT_MS ?? 25000),
  port: Number(process.env.PORT ?? 4000),
  host: process.env.HOST ?? '127.0.0.1',
  production: process.env.NODE_ENV === 'production',
  origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
  origins: (process.env.CORS_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
  storage: resolve(process.env.STORAGE_DIR ?? 'storage'),
  sessionHours: Number(process.env.SESSION_HOURS ?? 12),
  networks: (process.env.STAFF_NETWORKS ?? '127.0.0.0/8,::1/128')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
  cloudflareProxies: (process.env.CLOUDFLARE_TRUSTED_PROXIES ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
  proxies: (process.env.TRUSTED_PROXIES ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
};
export function validateRuntimeConfig() {
  if (!Number.isInteger(env.port) || env.port < 1 || env.port > 65535)
    throw new Error('PORT must be 1..65535');
  if (!Number.isFinite(env.sessionHours) || env.sessionHours <= 0 || env.sessionHours > 168)
    throw new Error('SESSION_HOURS must be >0 and <=168');
  if (!/^[0-9a-f]{64}$/i.test(process.env.RECEIPT_ENCRYPTION_KEY ?? ''))
    throw new Error('Set a random RECEIPT_ENCRYPTION_KEY (64 hex characters)');
  if (!/^[0-9a-f]{64}$/i.test(process.env.TABLE_QR_SECRET ?? ''))
    throw new Error('Set a random TABLE_QR_SECRET (64 hex characters)');
  if (!process.env.TURNSTILE_SECRET_KEY) throw new Error('Set TURNSTILE_SECRET_KEY');
  const publicWebUrl = new URL(process.env.PUBLIC_WEB_URL ?? '');
  if (!['https:', ...(!env.production ? ['http:'] : [])].includes(publicWebUrl.protocol))
    throw new Error('PUBLIC_WEB_URL must use HTTPS in production');
  if (!env.origins.length) throw new Error('Set at least one CORS_ORIGIN');
  if (
    !Number.isSafeInteger(env.sseHeartbeatMs) ||
    env.sseHeartbeatMs < 1 ||
    env.sseHeartbeatMs > 2147483647
  )
    throw new Error('SSE_HEARTBEAT_MS is outside the supported timer range');
  if (env.production && !env.proxies.length && !env.cloudflareProxies.length)
    throw new Error('Production requires TRUSTED_PROXIES or CLOUDFLARE_TRUSTED_PROXIES');
  if (
    env.production &&
    env.networks.length &&
    env.networks.every((range) => {
      const [address, prefix] = ipaddr.parseCIDR(range);
      return address.kind() === 'ipv4'
        ? address.range() === 'loopback' && prefix >= 8
        : address.range() === 'loopback' && prefix === 128;
    })
  )
    throw new Error('Production STAFF_NETWORKS cannot be loopback only');
  if (!env.networks.length)
    throw new Error('STAFF_NETWORKS must contain the trusted restaurant networks');
}
