import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Context } from './context.js';
import type { Connection } from '../repositories/database.js';
import { one } from '../repositories/database.js';
import { check } from '../utils/errors.js';
import { digest, canonical, decryptReceipt } from '../utils/security.js';
export type UIContext = Context & { headers: Record<string, string | undefined> };
export const sign = (s: string) =>
  createHmac('sha256', process.env.RECEIPT_ENCRYPTION_KEY!).update(s).digest('base64url');
export const csrf = (raw: string) => sign('csrf:' + raw);
export const camel = (v: any): any =>
  v instanceof Date
    ? v.toISOString()
    : Array.isArray(v)
      ? v.map(camel)
      : v && typeof v === 'object' && !Buffer.isBuffer(v)
        ? Object.fromEntries(
            Object.entries(v).map(([k, x]) => [
              k.replace(/_([a-z])/g, (_, c) => c.toUpperCase()),
              camel(x),
            ]),
          )
        : v;
export function pagination(x: UIContext) {
  const limit = x.query.limit === undefined ? 20 : Number(x.query.limit);
  check(Number.isInteger(limit) && limit > 0 && limit <= 100, 'limit phải từ 1 đến 100', 400);
  let offset = 0;
  if (x.query.cursor) {
    const [data, mac] = String(x.query.cursor).split('.');
    check(data && mac && sign(data) === mac, 'Cursor không hợp lệ', 400);
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString());
    check(parsed.actor === x.actor.id, 'Cursor thuộc chủ thể khác', 403);
    offset = parsed.offset;
    check(Number.isInteger(offset) && offset >= 0, 'Cursor không hợp lệ', 400);
  }
  return { limit, offset };
}
export function page(x: UIContext, rows: any[]) {
  const p = pagination(x),
    more = rows.length > p.limit,
    items = rows.slice(0, p.limit);
  const encoded = Buffer.from(
    JSON.stringify({ actor: x.actor.id, offset: p.offset + p.limit }),
  ).toString('base64url');
  return { items: camel(items), nextCursor: more ? encoded + '.' + sign(encoded) : null };
}
export function etag(row: any) {
  return '"' + digest(canonical(row)).toString('hex') + '"';
}
export function match(x: UIContext, row: any, required = true) {
  const expected = x.headers['if-match'];
  check(!required || expected, 'Cần If-Match từ lần đọc gần nhất', 428, 'PRECONDITION_REQUIRED');
  if (expected)
    check(
      expected === etag(row),
      'Dữ liệu đã được người khác thay đổi',
      412,
      'PRECONDITION_FAILED',
    );
}
export async function invoiceRevision(c: Connection, id: string, revision: any) {
  const i = await one(c, 'SELECT * FROM buffet.hoa_don WHERE ma_id=$1 FOR UPDATE', [id]);
  check(i, 'Không thấy bill', 404);
  check(
    Number.isInteger(revision) && i.checkout_revision === revision,
    'Phiên bản chốt bill đã thay đổi',
    409,
    'STALE_INVOICE_REVISION',
  );
  return i;
}
export const now = (x: Context) =>
  x.body.actualOccurredAt ? new Date(x.body.actualOccurredAt) : new Date();
export async function commandResult(x: UIContext, operation: string, key: string) {
  const mapping: Record<string, [keyof Context['db'], string]> = {
    KH05: ['operations', 'createOrder'],
    KH07: ['operations', 'cancelOrder'],
    KH10: ['operations', 'ui:KH10'],
    KH12: ['operations', 'ui:KH12'],
    NV03: ['operations', 'openVisit'],
    NV05: ['operations', 'addGuests'],
    NV09: ['operations', 'upgrade'],
    NV10: ['operations', 'extend'],
    NV12: ['operations', 'closeVisit'],
    NV49: ['operations', 'ui:NV49'],
    NV16: ['operations', 'revokeDevice'],
    NV19: ['operations', 'approve'],
    NV21: ['operations', 'exclude'],
    NV23: ['management', 'availability'],
    NV24: ['operations', 'serve'],
    NV25: ['operations', 'correctServing'],
    NV32: ['finance', 'checkout'],
    NV33: ['finance', 'cancelCheckout'],
    NV35: ['finance', 'provisional'],
    NV36: ['finance', 'recordPayment'],
    NV37: ['finance', 'confirmPayment'],
    NV38: ['finance', 'correctPayment'],
    NV39: ['finance', 'refund'],
    NV43: ['operations', 'reprint'],
    QL12: ['management', 'createGroup'],
    QL15: ['management', 'createDish'],
    QL22: ['management', 'createPolicy'],
    QL26: ['finance', 'ui:QL26'],
    QL28: ['management', 'createAccount'],
    QL30: ['management', 'password'],
  };
  const found = mapping[operation] ?? [
    operation.startsWith('QL') ? 'management' : 'operations',
    'ui:' + operation,
  ];
  const scope = `${x.actor.kind}:${x.actor.id}:${found[1]}:${key}`;
  const r = await one(
    x.db[found[0] as keyof Context['db']],
    'SELECT phan_hoi_json FROM buffet.bien_nhan_api WHERE pham_vi=$1',
    [scope],
  );
  check(r, 'Chưa có kết quả lệnh của chủ thể này', 404);
  return {
    operation,
    requestKey: key,
    status: 'completed',
    result: camel(decryptReceipt(r.response)),
  };
}

export const menuImageVersion = (storageKey: string) =>
  digest(storageKey).toString('hex').slice(0, 16);
export const menuImageUrl = (dishId: string, storageKey: string | null) =>
  storageKey ? '/api/v1/public/menu-images/' + dishId + '?v=' + menuImageVersion(storageKey) : null;
