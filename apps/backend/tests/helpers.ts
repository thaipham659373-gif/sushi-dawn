/**
 * GHI CHÚ ĐỌC MÃ — tests/helpers.ts
 * Vai trò: Tiện ích dựng database và HTTP cho các bài test.
 * Luồng: Tạo PGlite và chạy migration hoặc dùng PostgreSQL test → dựng HTTP/named pipe theo hệ điều hành → cung cấp mock Turnstile và hàm hỗ trợ.
 * Điểm đọc: testDatabases, mockTurnstile, testHttp.
 */
import { request } from 'node:http';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import type { Express } from 'express';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readdir, readFile } from 'node:fs/promises';
import type { Databases, Database, Connection } from '../src/repositories/database.js';
import { connectDatabases } from '../src/repositories/database.js';
import { normalizeRows } from '../src/repositories/row-names.js';
// Set TEST_DATABASE_MODE=postgres and three URLs for actual multi-connection tests.
export async function testDatabases(): Promise<Databases> {
  if (process.env.TEST_DATABASE_MODE === 'postgres') return connectDatabases();
  const db = {} as Databases;
  for (const name of ['management', 'operations', 'finance'] as const) {
    const p = new PGlite({ extensions: { pgcrypto }, parsers: { 20: (value: string) => value } });
    await p.waitReady;
    for (const file of (await readdir(new URL(`../migrations/${name}/`, import.meta.url)))
      .filter((f) => f.endsWith('.sql'))
      .sort())
      await p.exec(
        await readFile(new URL(`../migrations/${name}/${file}`, import.meta.url), 'utf8'),
      );
    const query = async (client: any, s: string, v?: any[]) => {
      const r = await client.query(s, v);
      return { rows: normalizeRows(r.rows), rowCount: r.affectedRows };
    };
    const adapter: Database = {
      query: (s, v) => query(p, s, v),
      close: () => p.close(),
      transaction: (fn) =>
        p.transaction(async (tx) => fn({ query: (s, v) => query(tx, s, v) } as Connection)),
    };
    db[name] = adapter;
  }
  return db;
}

export function mockTurnstile(t: import('node:test').TestContext) {
  process.env.TABLE_QR_SECRET = 'ab'.repeat(32);
  process.env.TURNSTILE_SECRET_KEY = 'test-secret';
  process.env.PUBLIC_WEB_URL = 'https://guest.example.test';
  const used = new Set<string>();
  const fetchReal = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url) !== 'https://challenges.cloudflare.com/turnstile/v0/siteverify')
      return fetchReal(url, init);
    const body = init?.body as URLSearchParams;
    const token = body.get('response');
    const success = !!token?.startsWith('test-') && !used.has(token) && !!body.get('remoteip');
    if (success) used.add(token!);
    return Response.json({ success });
  });
}

export async function testHttp(app: Express) {
  if (process.platform !== 'win32') {
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address() as { port: number };
    return { server, base: 'http://127.0.0.1:' + address.port + '/api/v1', send: fetch };
  }
  const socketPath = '\\\\.\\pipe\\sushi-' + randomUUID();
  const server = app.listen(socketPath);
  server.prependListener('connection', (socket) => {
    Object.defineProperty(socket, 'remoteAddress', { value: '127.0.0.1' });
  });
  await once(server, 'listening');
  const send = async (url: string, init?: RequestInit) => {
    const parsed = new Request(url, init);
    const headers = Object.fromEntries(parsed.headers);
    const bytes = Buffer.from(await parsed.arrayBuffer());
    if (bytes.length) headers['content-length'] = String(bytes.length);
    return new Promise<Response>((resolve, reject) => {
      const req = request(
        {
          socketPath,
          path: new URL(url).pathname + new URL(url).search,
          method: parsed.method,
          headers,
          signal: init?.signal ?? undefined,
        },
        (res) => {
          const status = res.statusCode!;
          resolve(
            new Response(
              [204, 205, 304].includes(status) ? null : (Readable.toWeb(res) as ReadableStream),
              { status, headers: res.headers as Record<string, string> },
            ),
          );
        },
      );
      req.on('error', reject);
      req.end(bytes);
    });
  };
  return { server, base: 'http://localhost/api/v1', send };
}
