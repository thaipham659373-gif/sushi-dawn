// =============================================================================
// MODEL · Yêu cầu từ bàn: gọi nhân viên, yêu cầu thanh toán.
// Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View.
// =============================================================================
import { check } from '../utils/errors.js';
import { one } from './db.js';
import type { Context, UIContext } from './shared/context.js';
import {
  lockOwnVisit,
  lockVisit,
  ownVisit,
  page,
  pagination,
  paymentRequested,
  receipt,
  resolveVisitId,
} from './shared/context.js';

/** Yêu cầu thanh toán của lượt (API cũ). (thao tác 'paymentRequests') */
export async function paymentRequestsOfVisit(x: Context): Promise<any> {
  const { db, params: p } = x,
    o = db.operations;
  ownVisit(x);
  const page = [x.query.limit, x.query.offset];
  return (
    await o.query(
      'SELECT * FROM buffet.yeu_cau_thanh_toan WHERE luot_buffet_id=$1 ORDER BY yeu_cau_luc DESC LIMIT $2 OFFSET $3',
      [p.visitId, ...page],
    )
  ).rows;
}

/** Tiếp nhận yêu cầu thanh toán (API cũ). (thao tác 'handlePaymentRequest') */
export async function handlePaymentRequestOfVisit(x: Context): Promise<any> {
  const { db, params: p, actor: a } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'handlePaymentRequest', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      await lockOwnVisit(c, x, visitId);
      const row = await one(
        c,
        "UPDATE buffet.yeu_cau_thanh_toan SET trang_thai='handled',xu_ly_luc=clock_timestamp(),nguoi_xu_ly_id=$3 WHERE ma_id=$1 AND luot_buffet_id=$2 AND trang_thai='open' RETURNING *",
        [p.requestId, visitId, a.id],
      );
      check(row, 'Yêu cầu không còn mở', 404);
      return row;
    }),
  );
  return result;
}

/** Gửi yêu cầu thanh toán (API cũ). (thao tác 'requestPayment') */
export async function requestPayment(x: Context): Promise<any> {
  const { db, actor: a } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'requestPayment', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      await lockOwnVisit(c, x, visitId);
      return (
        (await paymentRequested(c, visitId)) ??
        one(
          c,
          'INSERT INTO buffet.yeu_cau_thanh_toan(luot_buffet_id,phien_thiet_bi_yeu_cau_id) VALUES($1,$2) RETURNING *',
          [visitId, a.id],
        )
      );
    }),
  );
  return result;
}

/** KH09 · Yêu cầu thanh toán của bàn. */
export async function currentPaymentRequest(x: UIContext): Promise<any> {
  const { db, actor: a } = x,
    o = db.operations;
  return one(
    o,
    'SELECT * FROM buffet.yeu_cau_thanh_toan WHERE luot_buffet_id=$1 ORDER BY yeu_cau_luc DESC LIMIT 1',
    [a.visitId],
  );
}

/** KH10 · Khách bấm Yêu cầu thanh toán. */
export async function createPaymentRequest(x: UIContext): Promise<any> {
  const { db, actor: a } = x,
    o = db.operations;
  return o.transaction((c) =>
    receipt(c, x, 'ui:KH10', async () => {
      await lockVisit(c, a.visitId!);
      return (
        (await one(
          c,
          'SELECT * FROM buffet.yeu_cau_thanh_toan WHERE luot_buffet_id=$1 ORDER BY yeu_cau_luc DESC LIMIT 1',
          [a.visitId],
        )) ??
        one(
          c,
          'INSERT INTO buffet.yeu_cau_thanh_toan(luot_buffet_id,phien_thiet_bi_yeu_cau_id) VALUES($1,$2) RETURNING *',
          [a.visitId, a.id],
        )
      );
    }),
  );
}

/** KH11 · Yêu cầu hỗ trợ đang chờ. */
export async function currentAssistanceRequest(x: UIContext): Promise<any> {
  const { db, actor: a } = x,
    o = db.operations;
  return one(
    o,
    "SELECT * FROM buffet.yeu_cau_ho_tro WHERE luot_buffet_id=$1 AND trang_thai IN ('pending','accepted') ORDER BY tao_luc DESC LIMIT 1",
    [a.visitId],
  );
}

/** KH12 · Khách bấm Gọi nhân viên. */
export async function createAssistanceRequest(x: UIContext): Promise<any> {
  const { db, actor: a } = x,
    o = db.operations;
  return o.transaction((c) =>
    receipt(c, x, 'ui:KH12', async () => {
      await lockVisit(c, a.visitId!);
      check(
        !(await paymentRequested(c, a.visitId!)),
        'Lượt đã yêu cầu thanh toán',
        409,
        'PAYMENT_REQUESTED',
      );
      return (
        (await one(
          c,
          "SELECT * FROM buffet.yeu_cau_ho_tro WHERE luot_buffet_id=$1 AND trang_thai IN ('pending','accepted') LIMIT 1",
          [a.visitId],
        )) ??
        one(
          c,
          'INSERT INTO buffet.yeu_cau_ho_tro(luot_buffet_id,phien_thiet_bi_id) VALUES($1,$2) RETURNING *',
          [a.visitId, a.id],
        )
      );
    }),
  );
}

/** NV26 · Hàng chờ gọi nhân viên. */
export async function listAssistance(x: UIContext): Promise<any> {
  const { db } = x,
    o = db.operations,
    pg = pagination(x);
  const table = 'yeu_cau_ho_tro',
    order = 'tao_luc',
    deviceField = 'phien_thiet_bi_id';
  return page(
    x,
    (
      await o.query(
        `SELECT r.*,d.ma_id AS device_session_id,d.ten_khach,d.so_dien_thoai FROM buffet.${table} r LEFT JOIN buffet.phien_thiet_bi d ON d.ma_id=r.${deviceField} WHERE ($1::uuid IS NULL OR r.luot_buffet_id=$1) AND ($2::text IS NULL OR r.trang_thai=$2) ORDER BY r.${order},r.ma_id LIMIT $3 OFFSET $4`,
        [x.query.visitId ?? null, x.query.status ?? null, pg.limit + 1, pg.offset],
      )
    ).rows,
  );
}

/** NV29 · Danh sách yêu cầu thanh toán. */
export async function listPaymentRequests(x: UIContext): Promise<any> {
  const { db } = x,
    o = db.operations,
    pg = pagination(x);
  const table = 'yeu_cau_thanh_toan',
    order = 'yeu_cau_luc',
    deviceField = 'phien_thiet_bi_yeu_cau_id';
  return page(
    x,
    (
      await o.query(
        `SELECT r.*,d.ma_id AS device_session_id,d.ten_khach,d.so_dien_thoai FROM buffet.${table} r LEFT JOIN buffet.phien_thiet_bi d ON d.ma_id=r.${deviceField} WHERE ($1::uuid IS NULL OR r.luot_buffet_id=$1) AND ($2::text IS NULL OR r.trang_thai=$2) ORDER BY r.${order},r.ma_id LIMIT $3 OFFSET $4`,
        [x.query.visitId ?? null, x.query.status ?? null, pg.limit + 1, pg.offset],
      )
    ).rows,
  );
}

/** NV27 · Tiếp nhận gọi nhân viên. */
export async function acceptAssistance(x: UIContext): Promise<any> {
  const { db, params: p, actor: a } = x,
    o = db.operations;
  return o.transaction((c) =>
    receipt(c, x, 'ui:NV27', async () => {
      const table = 'yeu_cau_ho_tro';
      const r = await one(c, `SELECT * FROM buffet.${table} WHERE ma_id=$1`, [p.requestId]);
      check(r, 'Không thấy yêu cầu', 404);
      await lockVisit(c, r.visit_id ?? r.luot_buffet_id);
      const sql =
        "UPDATE buffet.yeu_cau_ho_tro SET trang_thai='accepted',tiep_nhan_luc=clock_timestamp(),nguoi_tiep_nhan_id=$2 WHERE ma_id=$1 AND trang_thai='pending' RETURNING *";
      const row = await one(c, sql, [p.requestId, a.id]);
      check(row, 'Yêu cầu đã đổi trạng thái');
      return row;
    }),
  );
}

/** NV28 · Ghi hỗ trợ xong. */
export async function completeAssistance(x: UIContext): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  return o.transaction((c) =>
    receipt(c, x, 'ui:NV28', async () => {
      const table = 'yeu_cau_ho_tro';
      const r = await one(c, `SELECT * FROM buffet.${table} WHERE ma_id=$1`, [p.requestId]);
      check(r, 'Không thấy yêu cầu', 404);
      await lockVisit(c, r.visit_id ?? r.luot_buffet_id);
      const sql =
        "UPDATE buffet.yeu_cau_ho_tro SET trang_thai='completed',hoan_tat_luc=clock_timestamp(),nguoi_hoan_tat_id=$2,ghi_chu=$3 WHERE ma_id=$1 AND trang_thai='accepted' RETURNING *";
      const row = await one(c, sql, [p.requestId, a.id, b.note ?? null]);
      check(row, 'Yêu cầu đã đổi trạng thái');
      return row;
    }),
  );
}

/** NV30 · Tiếp nhận yêu cầu thanh toán. */
export async function handlePaymentRequest(x: UIContext): Promise<any> {
  const { db, params: p, actor: a } = x,
    o = db.operations;
  return o.transaction((c) =>
    receipt(c, x, 'ui:NV30', async () => {
      const table = 'yeu_cau_thanh_toan';
      const r = await one(c, `SELECT * FROM buffet.${table} WHERE ma_id=$1`, [p.requestId]);
      check(r, 'Không thấy yêu cầu', 404);
      await lockVisit(c, r.visit_id ?? r.luot_buffet_id);
      const sql =
        "UPDATE buffet.yeu_cau_thanh_toan SET trang_thai='handled',xu_ly_luc=clock_timestamp(),nguoi_xu_ly_id=$2 WHERE ma_id=$1 AND trang_thai='open' RETURNING *";
      const row = await one(c, sql, [p.requestId, a.id]);
      check(row, 'Yêu cầu đã đổi trạng thái');
      return row;
    }),
  );
}
