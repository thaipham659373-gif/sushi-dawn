/**
 * GHI CHÚ ĐỌC MÃ — tests/cloudflare-ip.test.ts
 * Vai trò: Kiểm thử xác định IP và rate limit qua Cloudflare.
 * Luồng: Dựng ứng dụng thử → gửi header/IP giả lập → kiểm tra proxy tin cậy, chống giả mạo và tách giới hạn theo khách.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import type { Databases } from '../src/repositories/database.js';
import { testHttp } from './helpers.js';

async function withApp(
  peers: string[],
  run: (client: Awaited<ReturnType<typeof testHttp>>) => Promise<void>,
) {
  const previous = env.cloudflareProxies;
  env.cloudflareProxies = peers;
  try {
    const client = await testHttp(createApp({} as Databases));
    try {
      await run(client);
    } finally {
      await new Promise<void>((resolve) => client.server.close(() => resolve()));
    }
  } finally {
    env.cloudflareProxies = previous;
  }
}

test('Cloudflare visitors on one proxy get separate rate limits and forwarded chains are ignored', async () => {
  await withApp(['127.0.0.1'], async ({ send, base }) => {
    const request = (ip: string, forwarded: string) =>
      send(base + '/auth/login', {
        headers: { 'CF-Connecting-IP': ip, 'X-Forwarded-For': forwarded },
      });
    for (let i = 0; i < 20; i++) {
      const res = await request('203.0.113.1', '198.51.100.' + i);
      assert.equal(res.status, 404);
      await res.text();
    }
    assert.equal((await request('::ffff:203.0.113.1', '198.51.100.50')).status, 429);
    assert.equal((await request('203.0.113.2', '198.51.100.50')).status, 404);
    for (const headers of [{}, { 'CF-Connecting-IP': '203.0.113.1, 203.0.113.2' }]) {
      const res = await send(base + '/health/live', { headers: headers as Record<string, string> });
      assert.equal(res.status, 400);
      assert.equal((await res.json()).error.code, 'INVALID_CLIENT_IP');
    }
  });
});

test('A direct connection outside the Cloudflare peer list cannot claim a visitor IP', async () => {
  await withApp(['192.0.2.0/24'], async ({ send, base }) => {
    const res = await send(base + '/health/live', {
      headers: { 'CF-Connecting-IP': '203.0.113.1' },
    });
    assert.equal(res.status, 403);
    assert.equal((await res.json()).error.code, 'UNTRUSTED_PROXY');
  });
});
