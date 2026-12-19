// =============================================================================
// MODEL · Phần dùng chung cho mọi model
// -----------------------------------------------------------------------------
// - Context: "ngữ cảnh thao tác" controller chuyển xuống model: ai đang gọi (actor),
//   dữ liệu gửi lên (body), tham số đường dẫn (params), truy vấn (query), khóa chống ghi trùng.
// - receipt(): chống ghi trùng (Idempotency-Key). Cùng khóa + cùng nội dung -> trả lại kết quả cũ.
// - Khóa lượt (lockVisit, lockOwnVisit, assertMutable): mọi thao tác ghi trên một lượt khóa dòng
//   lượt trước để hai người bấm cùng lúc không làm sai số liệu.
// - Phân trang (pagination, page) và kiểm tra If-Match (match).
// =============================================================================
import { camel } from '../../utils/case.js';
import { check } from '../../utils/errors.js';
import { etag } from '../../utils/etag.js';
import { canonical, decryptReceipt, digest, encryptReceipt } from '../../utils/security.js';
import { sign } from '../../utils/signing.js';
import type { Connection, Databases, Row } from '../db.js';
import { one } from '../db.js';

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
/** Ngữ cảnh của API giao diện: thêm header If-Match / If-None-Match và token phiên (để tạo CSRF). */
export type UIContext = Context & {
  headers: Record<string, string | undefined>;
  sessionToken?: string;
};

/** Chống ghi trùng: lưu kết quả lần đầu theo (chủ thể, thao tác, Idempotency-Key). */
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

/** Khóa dòng lượt (FOR UPDATE). open=true: lượt phải còn mở. */
export async function lockVisit(c: Connection, id: string, open = true) {
  const v = await one(c, 'SELECT * FROM buffet.luot_buffet WHERE ma_id=$1 FOR UPDATE', [id]);
  check(v, 'Không tìm thấy lượt', 404);
  if (open) check(v.status === 'open', 'Lượt đã đóng');
  return v;
}

/** Yêu cầu thanh toán đầu tiên của lượt (null nếu bàn chưa yêu cầu). */
export function paymentRequested(c: Connection, visitId: string) {
  return one(c, 'SELECT * FROM buffet.yeu_cau_thanh_toan WHERE luot_buffet_id=$1 LIMIT 1', [
    visitId,
  ]);
}

/** Lượt còn sửa được: bill chưa chốt; deadline=true thì còn hạn gọi món và chưa yêu cầu thanh toán. */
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

/** Máy khách chỉ được đọc lượt của chính mình. */
export function ownVisit(x: { actor: Actor; params: Record<string, string> }) {
  if (x.actor.kind === 'device')
    check(x.params.visitId === x.actor.visitId, 'Thiết bị không thuộc lượt này', 403);
}

/**
 * Tìm lượt mà thao tác đang nhắm tới (theo mã lượt, đơn, dòng món, lần giao hoặc máy khách)
 * và chặn máy khách thao tác trên lượt khác.
 */
export async function resolveVisitId(x: Context): Promise<string | undefined> {
  const { db, params: p, actor: a } = x,
    o = db.operations;
  // Order/item/device endpoints derive their visit before locking; ownership is rechecked inside.
  let visitId = p.visitId;
  if (p.orderId)
    visitId = (
      await one(o, 'SELECT luot_buffet_id FROM buffet.don_goi_mon WHERE ma_id=$1', [p.orderId])
    )?.visit_id;
  if (p.itemId)
    visitId = (
      await one(o, 'SELECT luot_buffet_id FROM buffet.chi_tiet_don_mon WHERE ma_id=$1', [p.itemId])
    )?.visit_id;
  if (p.deliveryId)
    visitId = (
      await one(
        o,
        'SELECT i.luot_buffet_id FROM buffet.lan_giao_mon d JOIN buffet.chi_tiet_don_mon i ON i.ma_id=d.chi_tiet_don_mon_id WHERE d.ma_id=$1',
        [p.deliveryId],
      )
    )?.visit_id;
  if (p.deviceId)
    visitId = (
      await one(o, 'SELECT luot_buffet_id FROM buffet.phien_thiet_bi WHERE ma_id=$1', [p.deviceId])
    )?.visit_id;
  if (a.kind === 'device') check(visitId === a.visitId, 'Không có quyền truy cập lượt', 403);
  return visitId;
}

/** Khóa lượt đang mở; nếu người gọi là máy khách thì máy đó phải chưa bị thu hồi. */
export async function lockOwnVisit(c: Connection, x: Context, visitId: string) {
  const a = x.actor;
  const v = await lockVisit(c, visitId, true);
  if (a.kind === 'device') {
    check(
      await one(
        c,
        'SELECT ma_id FROM buffet.phien_thiet_bi WHERE ma_id=$1 AND luot_buffet_id=$2 AND thu_hoi_luc IS NULL',
        [a.id, visitId],
      ),
      'Phiên đã thu hồi',
      401,
    );
  }
  return v;
}

/** Tìm lượt của bill / khoản thu mà thao tác tài chính nhắm tới. */
export async function billVisitId(x: Context): Promise<string> {
  const { db, params: p } = x,
    f = db.finance;
  let visitId = p.visitId;
  if (p.invoiceId)
    visitId = (
      await one(f, 'SELECT luot_buffet_id FROM buffet.hoa_don WHERE ma_id=$1', [p.invoiceId])
    )?.visit_id;
  if (p.paymentId)
    visitId = (
      await one(
        f,
        'SELECT i.luot_buffet_id FROM buffet.khoan_thanh_toan p JOIN buffet.hoa_don i ON i.ma_id=p.hoa_don_id WHERE p.ma_id=$1',
        [p.paymentId],
      )
    )?.visit_id;
  check(visitId, 'Không thấy bill/lượt', 404);
  return visitId;
}

/** Đọc limit / cursor của danh sách (cursor có chữ ký, gắn với người gọi). */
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

/** Cắt danh sách thành một trang { items, nextCursor }. */
export function page(x: UIContext, rows: any[]) {
  const p = pagination(x),
    more = rows.length > p.limit,
    items = rows.slice(0, p.limit);
  const encoded = Buffer.from(
    JSON.stringify({ actor: x.actor.id, offset: p.offset + p.limit }),
  ).toString('base64url');
  return { items: camel(items), nextCursor: more ? encoded + '.' + sign(encoded) : null };
}

/** So If-Match với phiên bản hiện tại của dòng dữ liệu (chặn ghi đè thay đổi của người khác). */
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

/** Khóa bill và kiểm tra đúng phiên bản chốt (checkout revision). */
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

/** Thời điểm thực tế của thao tác (phiếu giấy ghi lại thời điểm cũ). */
export const now = (x: Context) =>
  x.body.actualOccurredAt ? new Date(x.body.actualOccurredAt) : new Date();
