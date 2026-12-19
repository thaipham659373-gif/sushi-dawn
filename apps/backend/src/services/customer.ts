/**
 * GHI CHÚ ĐỌC MÃ — src/services/customer.ts
 * Vai trò: Kiểm tra thông tin khách, chữ ký QR bàn và Turnstile.
 * Luồng: Chuẩn hóa thông tin → kiểm tra khóa QR theo bàn → gửi token Turnstile để xác minh → trả dữ liệu hợp lệ hoặc lỗi.
 * Điểm đọc: customerInformation, parseCustomer, tableKey, verifyTable, verifyTurnstile.
 */
import { z } from 'zod';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { digest } from '../utils/security.js';
import { check, ApiError } from '../utils/errors.js';

export const customerInformation = z.object({
  guestName: z
    .string()
    .trim()
    .min(1)
    .refine((value) => [...value].length <= 50, 'Maximum 50 characters'),
  phoneNumber: z
    .string()
    .transform((value) => value.replace(/[\s.-]/g, ''))
    .refine((value) => /^0[0-9]{9}$/.test(value), 'Expected 10 digits starting with 0'),
});

export function parseCustomer<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new ApiError(422, 'VALIDATION_ERROR', 'Invalid guest information', result.error.issues);
  return result.data;
}

export function tableKey(id: string) {
  const secret = process.env.TABLE_QR_SECRET;
  check(secret && /^[a-f0-9]{64}$/i.test(secret), 'Missing TABLE_QR_SECRET', 503);
  return createHmac('sha256', secret)
    .update('table-key:' + id)
    .digest('base64url');
}

export function verifyTable<T extends Record<string, any>>(
  table: T | undefined,
  key: unknown,
): asserts table is T {
  check(
    table && typeof key === 'string' && timingSafeEqual(digest(key), digest(tableKey(table.id))),
    'Table not found',
    404,
    'NOT_FOUND',
  );
}

const turnstileRedemptions = new Map<string, number>();
let nextRedemptionCleanup = 0;

export async function verifyTurnstile(token: unknown, ip: string | undefined) {
  check(
    typeof token === 'string' && token.length > 0 && token.length <= 2048,
    'Turnstile verification failed',
    403,
    'TURNSTILE_FAILED',
  );
  const secret = process.env.TURNSTILE_SECRET_KEY;
  check(secret, 'Missing TURNSTILE_SECRET_KEY', 503);
  const now = Date.now();
  if (now >= nextRedemptionCleanup) {
    for (const [key, expiresAt] of turnstileRedemptions) {
      if (now >= expiresAt) turnstileRedemptions.delete(key);
    }
    nextRedemptionCleanup = now + 60_000;
  }
  const key = digest(token).toString('hex');
  check(
    (turnstileRedemptions.get(key) ?? 0) <= now,
    'Turnstile verification failed',
    403,
    'TURNSTILE_FAILED',
  );
  turnstileRedemptions.set(key, now + 300_000);
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set('remoteip', ip);
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
    signal: AbortSignal.timeout(5000),
  })
    .then(async (r) => (r.ok ? await r.json() : null))
    .catch(() => null);
  if (response?.success !== true) turnstileRedemptions.delete(key);
  check(response?.success === true, 'Turnstile verification failed', 403, 'TURNSTILE_FAILED');
}
