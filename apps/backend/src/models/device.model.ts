// =============================================================================
// MODEL · Máy khách (điện thoại quét QR): phiên, tên / SĐT, thu hồi.
// Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View.
// =============================================================================
import { check } from '../utils/errors.js';
import { digest, token } from '../utils/security.js';
import { reason } from '../validators/ui.js';
import { customerInformation, parseCustomer } from './customer.model.js';
import type { Databases } from './db.js';
import { one } from './db.js';
import type { Context, UIContext } from './shared/context.js';
import {
  lockOwnVisit,
  lockVisit,
  ownVisit,
  paymentRequested,
  receipt,
  resolveVisitId,
} from './shared/context.js';

import { lastVisitMessage } from './chat.model.js';
import { runOperation } from './shared/run.js';

/** Danh sách máy khách của lượt (API cũ). (thao tác 'devices') */
export async function list(x: Context): Promise<any> {
  const { db, params: p } = x,
    o = db.operations;
  ownVisit(x);
  const page = [x.query.limit, x.query.offset];
  return (
    await o.query(
      'SELECT ma_id,luot_buffet_id,tham_gia_luc,truy_cap_gan_nhat_luc,thu_hoi_luc,ly_do_thu_hoi FROM buffet.phien_thiet_bi WHERE luot_buffet_id=$1 ORDER BY tham_gia_luc DESC LIMIT $2 OFFSET $3',
      [p.visitId, ...page],
    )
  ).rows;
}

/** Thu hồi một máy khách. (thao tác 'revokeDevice') */
export async function revoke(x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'revokeDevice', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      await lockOwnVisit(c, x, visitId);
      await c.query(
        'UPDATE buffet.phien_thiet_bi SET thu_hoi_luc=clock_timestamp(),nguoi_thu_hoi_id=$2,ly_do_thu_hoi=$3 WHERE ma_id=$1 AND thu_hoi_luc IS NULL',
        [p.deviceId, a.id, b.reason],
      );
      return { revoked: true };
    }),
  );
  return result;
}

/** KH02 · Phiên máy khách + lượt + quyền gọi món. */
export async function currentSession(x: UIContext): Promise<any> {
  const { db, actor: a } = x,
    o = db.operations;
  const visit = await runOperation(x, 'visit', {}, { visitId: a.visitId });
  const bill = await one(
    db.finance,
    'SELECT trang_thai FROM buffet.hoa_don WHERE luot_buffet_id=$1',
    [a.visitId],
  );
  const requestedPayment = !!(await paymentRequested(o, a.visitId!));
  return {
    requestedPayment,
    chatLastMessageAt: lastVisitMessage(a.visitId)?.sentAt ?? null,
    table: await one(o, 'SELECT ma_id, ma, ten_ban FROM buffet.ban_an WHERE ma_id=$1', [
      visit.dining_table_id,
    ]),
    device: await one(
      o,
      'SELECT ma_id,ten_khach,so_dien_thoai FROM buffet.phien_thiet_bi WHERE ma_id=$1',
      [a.id],
    ),
    visit,
    serverTime: new Date().toISOString(),
    canOrder:
      visit.status === 'open' &&
      new Date(visit.order_deadline).getTime() > Date.now() &&
      (!bill || bill.status === 'draft') &&
      !requestedPayment,
  };
}

/** NV13 · Các máy khách của lượt. */
export async function listForStaff(x: UIContext): Promise<any> {
  const { db, params: p, actor: a } = x,
    o = db.operations;
  const visitId = p.visitId ?? a.visitId;
  const devices = (
    await o.query(
      `SELECT d.ma_id,d.ten_khach,d.so_dien_thoai,
      d.tham_gia_luc AS joined_at,d.truy_cap_gan_nhat_luc AS last_seen_at,d.thu_hoi_luc,d.ly_do_thu_hoi AS revoke_reason,
      d.sua_thong_tin_luc,d.nguoi_sua_thong_tin_id,
      (SELECT count(*)::int FROM buffet.don_goi_mon m WHERE m.phien_thiet_bi_tao_id=d.ma_id) AS order_count
      FROM buffet.phien_thiet_bi d WHERE d.luot_buffet_id=$1 ORDER BY (d.thu_hoi_luc IS NOT NULL), d.tham_gia_luc,d.ma_id`,
      [visitId],
    )
  ).rows;
  return { devices, sessions: devices };
}

/** NV49 · Sửa tên / SĐT của máy khách. */
export async function updateGuestInfo(x: UIContext): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  const data = parseCustomer(customerInformation.partial().strict(), b);
  check(
    data.guestName !== undefined || data.phoneNumber !== undefined,
    'Provide guestName or phoneNumber',
    422,
  );
  return o.transaction((c) =>
    receipt(c, x, 'ui:NV49', async () => {
      const device = await one(
        c,
        'SELECT luot_buffet_id FROM buffet.phien_thiet_bi WHERE ma_id=$1',
        [p.sessionId],
      );
      check(device, 'Device session not found', 404);
      await lockVisit(c, device.visit_id);
      return one(
        c,
        `UPDATE buffet.phien_thiet_bi SET ten_khach=COALESCE($2,ten_khach),
        so_dien_thoai=COALESCE($3,so_dien_thoai),sua_thong_tin_luc=clock_timestamp(),nguoi_sua_thong_tin_id=$4
        WHERE ma_id=$1 RETURNING ma_id,ten_khach,so_dien_thoai,sua_thong_tin_luc,nguoi_sua_thong_tin_id`,
        [p.sessionId, data.guestName ?? null, data.phoneNumber ?? null, a.id],
      );
    }),
  );
}

/** NV16 · Thu hồi máy khách. */
export async function revokeFromStaff(x: UIContext): Promise<any> {
  const { body: b, params: p } = x;
  return runOperation(x, 'revokeDevice', reason.parse(b), { deviceId: p.sessionId });
}

// ---------------------------------------------------------------------------
// Dùng cho vào bàn (KH01) và middleware xác thực máy khách
// ---------------------------------------------------------------------------

/** Tìm máy khách theo token (lượt còn mở, máy chưa bị thu hồi). */
export async function findByToken(db: Databases, credential: string) {
  return one(
    db.operations,
    `SELECT d.* FROM buffet.phien_thiet_bi d JOIN buffet.luot_buffet v ON v.ma_id=d.luot_buffet_id WHERE d.ma_bam_token=$1 AND d.thu_hoi_luc IS NULL AND v.trang_thai='open'`,
    [digest(credential)],
  );
}

/** Ghi lần truy cập gần nhất của máy (tối đa 1 lần/phút). */
export async function touch(db: Databases, deviceId: string) {
  await db.operations.query(
    "UPDATE buffet.phien_thiet_bi SET truy_cap_gan_nhat_luc=clock_timestamp() WHERE ma_id=$1 AND thu_hoi_luc IS NULL AND (truy_cap_gan_nhat_luc IS NULL OR truy_cap_gan_nhat_luc <= now()-interval '1 minute')",
    [deviceId],
  );
}

/**
 * KH01 · Tạo phiên máy cho bàn đang mở. Máy đã có phiên hợp lệ của đúng lượt (quét lại QR)
 * thì dùng lại phiên cũ. Trả { id, visit_id, token } — token đặt vào cookie HttpOnly.
 */
export async function activate(
  db: Databases,
  tableId: string,
  customer: { guestName: string; phoneNumber: string },
  existing: string | undefined,
) {
  return db.operations.transaction(async (c) => {
    const visit = await one(
      c,
      "SELECT ma_id FROM buffet.luot_buffet WHERE ban_an_id=$1 AND trang_thai='open' FOR UPDATE",
      [tableId],
    );
    check(visit, 'Table is not open', 409, 'TABLE_NOT_OPEN');
    if (existing) {
      const session = await one(
        c,
        'SELECT ma_id, luot_buffet_id FROM buffet.phien_thiet_bi WHERE ma_bam_token=$1 AND luot_buffet_id=$2 AND thu_hoi_luc IS NULL AND ten_khach IS NOT NULL AND so_dien_thoai IS NOT NULL',
        [digest(existing), visit.id],
      );
      if (session) return { id: session!.id, visit_id: session!.visit_id, token: existing };
    }
    const raw = token();
    const session = await one(
      c,
      'INSERT INTO buffet.phien_thiet_bi(luot_buffet_id,ma_bam_token,ten_khach,so_dien_thoai) VALUES($1,$2,$3,$4) RETURNING ma_id,luot_buffet_id',
      [visit.id, digest(raw), customer.guestName, customer.phoneNumber],
    );
    return { id: session!.id, visit_id: session!.visit_id, token: raw };
  });
}
