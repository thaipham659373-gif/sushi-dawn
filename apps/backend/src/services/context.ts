import type { Connection, Databases, Row } from '../repositories/database.js';
import { one } from '../repositories/database.js';
import { check } from '../utils/errors.js';
import { canonical, digest, encryptReceipt, decryptReceipt } from '../utils/security.js';
export interface Actor {
  kind: 'account' | 'device' | 'agent';
  id: string;
  role?: 'staff' | 'manager';
  visitId?: string;
  sessionId?: string;
}
export interface Context {
  db: Databases;
  actor: Actor;
  body: Row;
  params: Record<string, string>;
  query: Row;
  key?: string;
}
export async function receipt(
  c: Connection,
  x: Context,
  operation: string,
  fn: () => Promise<any>,
) {
  check(x.key, 'Thiếu Idempotency-Key UUID', 400, 'IDEMPOTENCY_REQUIRED');
  const scope = `${x.actor.kind}:${x.actor.id}:${operation}:${x.key}`;
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [scope]);
  const hash = digest(canonical({ body: x.body, params: x.params }));
  const old = await one(c, 'SELECT * FROM buffet.bien_nhan_api WHERE pham_vi=$1', [scope]);
  if (old) {
    check(Buffer.from(old.request_hash).equals(hash), 'Idempotency-Key đã dùng với nội dung khác');
    return decryptReceipt(old.response);
  }
  const response = await fn();
  await c.query(
    'INSERT INTO buffet.bien_nhan_api(pham_vi,ma_bam_yeu_cau,phan_hoi_json) VALUES($1,$2,$3)',
    [scope, hash, JSON.stringify(encryptReceipt(response))],
  );
  return response;
}
export async function lockVisit(c: Connection, id: string, open = true) {
  const v = await one(c, 'SELECT * FROM buffet.luot_buffet WHERE ma_id=$1 FOR UPDATE', [id]);
  check(v, 'Không tìm thấy lượt', 404);
  if (open) check(v.status === 'open', 'Lượt đã đóng');
  return v;
}
export function paymentRequested(c: Connection, visitId: string) {
  return one(c, 'SELECT * FROM buffet.yeu_cau_thanh_toan WHERE luot_buffet_id=$1 LIMIT 1', [
    visitId,
  ]);
}

export async function assertMutable(x: Context, c: Connection, id: string, deadline = false) {
  const v = await lockVisit(c, id);
  const invoice = await one(
    x.db.finance,
    'SELECT trang_thai FROM buffet.hoa_don WHERE luot_buffet_id=$1',
    [id],
  );
  check(!invoice || invoice.status === 'draft', 'Bill đã chốt hoặc đã thu đủ');
  if (deadline)
    check(!(await paymentRequested(c, id)), 'Lượt đã yêu cầu thanh toán', 409, 'PAYMENT_REQUESTED');
  if (deadline) check(new Date(v.order_deadline).getTime() > Date.now(), 'Đã hết thời hạn gọi món');
  return v;
}
