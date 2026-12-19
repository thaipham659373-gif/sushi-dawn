/**
 * GHI CHÚ ĐỌC MÃ — tests/domain.test.ts
 * Vai trò: Kiểm thử các quy tắc và hàm độc lập.
 * Luồng: Chuẩn bị dữ liệu nhỏ → gọi hàm tính tiền/ngày/mã hóa/cấu hình → so kết quả bằng assert.
 */
import { env, validateRuntimeConfig } from '../src/config/env.js';
import test from 'node:test';
import { normalizeQueryResult } from '../src/repositories/database.js';
import assert from 'node:assert/strict';
test('pg hỗ trợ migration nhiều câu SQL và chuẩn hóa đúng kết quả', () => {
  assert.deepEqual(
    normalizeQueryResult([
      { rows: [], rowCount: null },
      { rows: [{ ma_id: 'x' }], rowCount: 1 },
    ]),
    { rows: [{ id: 'x' }], rowCount: 1 },
  );
});
import { priceBill, businessDate, paymentSplit } from '../src/utils/money.js';
import {
  hashPassword,
  verifyPassword,
  encryptReceipt,
  decryptReceipt,
} from '../src/utils/security.js';
test('Ưu đãi miễn đúng một vé rẻ nhất, gồm nâng gói và giữ phí gia hạn', () => {
  const tickets = [
    { id: 'a', ticket_no: 1, age_category: 'adult', initial_amount_vnd: '179000' },
    {
      id: 'b',
      ticket_no: 2,
      age_category: 'child',
      initial_amount_vnd: '125300',
      departed_at: new Date(),
    },
    ...['c', 'd', 'e', 'f', 'g', 'h'].map((id) => ({ id, initial_amount_vnd: '179000' })),
  ];
  const price = priceBill(
    tickets,
    [
      { id: 'u', ticket_id: 'b', charge_kind: 'upgrade', amount_vnd: '42000' },
      { id: 'e', ticket_id: 'b', charge_kind: 'extension', amount_vnd: '42000' },
    ],
    true,
  );
  assert.equal(price.items.filter((i) => i.item_kind === 'holiday_discount').length, 1);
  assert.equal(price.items.at(-1)!.amount_vnd, '-167300');
  assert.equal(price.total, String(7 * 179000 + 42000));
});
test('Ngày kinh doanh trước và đúng 09:00 giờ Việt Nam', () => {
  assert.equal(businessDate(new Date('2026-10-31T08:59:59+07:00')), '2026-10-30');
  assert.equal(businessDate(new Date('2026-10-31T09:00:00+07:00')), '2026-10-31');
});
test('Tách chuyển thiếu, chuyển thừa và tiền thừa tiền mặt', () => {
  assert.deepEqual(paymentSplit(100n, 150n, 'bank_transfer'), { applied: 100n, change: 0n });
  assert.deepEqual(paymentSplit(200n, 150n, 'cash'), { applied: 150n, change: 50n });
  assert.deepEqual(paymentSplit(100n, 150n, 'cash'), { applied: 100n, change: 0n });
});
test('Mật khẩu và biên nhận không lưu token thô', async () => {
  process.env.RECEIPT_ENCRYPTION_KEY = '12'.repeat(32);
  const h = await hashPassword('correct horse battery');
  assert(await verifyPassword('correct horse battery', h));
  assert(!(await verifyPassword('wrong', h)));
  const e = encryptReceipt({ token: 'secret' });
  assert(!JSON.stringify(e).includes('secret'));
  assert.deepEqual(decryptReceipt(e), { token: 'secret' });
  assert.throws(() => decryptReceipt({ ...e, tag: '00'.repeat(16) }));
});

test('Production requires proxy configuration and a non-loopback staff network', () => {
  const prior = {
    production: env.production,
    networks: env.networks,
    proxies: env.proxies,
    cloudflareProxies: env.cloudflareProxies,
  };
  const keys = [
    'RECEIPT_ENCRYPTION_KEY',
    'TABLE_QR_SECRET',
    'TURNSTILE_SECRET_KEY',
    'PUBLIC_WEB_URL',
  ];
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    process.env.RECEIPT_ENCRYPTION_KEY = '10'.repeat(32);
    process.env.TABLE_QR_SECRET = '20'.repeat(32);
    process.env.TURNSTILE_SECRET_KEY = 'test';
    process.env.PUBLIC_WEB_URL = 'https://guest.example.test';
    Object.assign(env, {
      production: true,
      proxies: [],
      cloudflareProxies: [],
      networks: ['127.1.2.3/32', '::1/128'],
    });
    assert.throws(validateRuntimeConfig, /Production requires/);
    env.cloudflareProxies = ['127.0.0.1'];
    assert.throws(validateRuntimeConfig, /loopback only/);
    env.networks = ['198.51.100.50/32'];
    assert.doesNotThrow(validateRuntimeConfig);
  } finally {
    Object.assign(env, prior);
    for (const key of keys)
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
  }
});
