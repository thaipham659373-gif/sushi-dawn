/**
 * GHI CHÚ ĐỌC MÃ — src/services/context.ts
 * Vai trò: Các hàng rào giao dịch dùng chung: chống ghi trùng và khóa lượt.
 * Luồng: receipt khóa key, so hash và đọc/lưu kết quả; lockVisit khóa lượt; assertMutable kiểm tra lượt, bill và thời hạn.
 * Điểm đọc: receipt, lockVisit, paymentRequested, assertMutable.
 */
import type { Context } from '../models/context.js';
import type { Connection } from '../models/database.js';
import * as queries from '../repositories/context.repository.js';
import { check } from '../utils/errors.js';
import { canonical, decryptReceipt, digest, encryptReceipt } from '../utils/security.js';
export type { Actor, Context } from '../models/context.js';
export async function receipt(
  c: Connection,
  x: Context,
  operation: string,
  fn: () => Promise<any>,
) {
  check(x.key, 'Thiếu Idempotency-Key UUID', 400, 'IDEMPOTENCY_REQUIRED');
  const scope = `${x.actor.kind}:${x.actor.id}:${operation}:${x.key}`;
  await queries.lockDatabaseForReceipt(c, [scope]);
  const hash = digest(canonical({ body: x.body, params: x.params }));
  const old = await queries.findBienNhanApiForReceipt(c, [scope]);
  if (old) {
    check(Buffer.from(old.request_hash).equals(hash), 'Idempotency-Key đã dùng với nội dung khác');
    return decryptReceipt(old.response);
  }
  const response = await fn();
  await queries.insertBienNhanApiForReceipt(c, [
    scope,
    hash,
    JSON.stringify(encryptReceipt(response)),
  ]);
  return response;
}
export async function lockVisit(c: Connection, id: string, open = true) {
  const v = await queries.findLuotBuffetForUpdateForLockVisit(c, [id]);
  check(v, 'Không tìm thấy lượt', 404);
  if (open) check(v.status === 'open', 'Lượt đã đóng');
  return v;
}
export function paymentRequested(c: Connection, visitId: string) {
  return queries.findYeuCauThanhToanForPaymentRequested(c, [visitId]);
}

export async function assertMutable(x: Context, c: Connection, id: string, deadline = false) {
  const v = await lockVisit(c, id);
  const invoice = await queries.findHoaDonForAssertMutable(x.db.finance, [id]);
  check(!invoice || invoice.status === 'draft', 'Bill đã chốt hoặc đã thu đủ');
  if (deadline)
    check(!(await paymentRequested(c, id)), 'Lượt đã yêu cầu thanh toán', 409, 'PAYMENT_REQUESTED');
  if (deadline) check(new Date(v.order_deadline).getTime() > Date.now(), 'Đã hết thời hạn gọi món');
  return v;
}
