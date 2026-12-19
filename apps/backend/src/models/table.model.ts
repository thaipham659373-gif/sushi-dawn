// =============================================================================
// MODEL · Bàn ăn: danh sách, trạng thái, mã QR cố định.
// Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View.
// =============================================================================
import { createHmac, timingSafeEqual } from 'node:crypto';
import { check } from '../utils/errors.js';
import { digest } from '../utils/security.js';
import type { Databases } from './db.js';
import { one } from './db.js';
import type { Context, UIContext } from './shared/context.js';
import { ownVisit, page, pagination, receipt, resolveVisitId } from './shared/context.js';

import { lastVisitMessage } from './chat.model.js';
import { itemProgress } from './order.model.js';
import { runOperation } from './shared/run.js';

/** Khóa bí mật của bàn in trên mã QR (HMAC theo mã bàn). */
export function tableKey(id: string) {
  const secret = process.env.TABLE_QR_SECRET;
  check(secret && /^[a-f0-9]{64}$/i.test(secret), 'Missing TABLE_QR_SECRET', 503);
  return createHmac('sha256', secret)
    .update('table-key:' + id)
    .digest('base64url');
}

/** Kiểm tra khóa QR khớp với bàn (so sánh an toàn thời gian). */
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

/** Danh sách bàn kèm lượt đang mở (API cũ). (thao tác 'tables') */
export async function listWithOpenVisit(x: Context): Promise<any> {
  const { db } = x,
    o = db.operations;
  ownVisit(x);
  const page = [x.query.limit, x.query.offset];
  return (
    await o.query(
      `SELECT t.*,v.ma_id AS luot_buffet_id,v.han_goi_mon FROM buffet.ban_an t LEFT JOIN buffet.luot_buffet v ON v.ban_an_id=t.ma_id AND v.trang_thai='open' ORDER BY t.ma LIMIT $1 OFFSET $2`,
      page,
    )
  ).rows;
}

/** Thêm bàn. (thao tác 'createTable') */
export async function create(x: Context): Promise<any> {
  const { db, body: b } = x,
    o = db.operations;
  await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'createTable', async () => {
      return one(c, 'INSERT INTO buffet.ban_an(ma,ten_ban) VALUES($1,$2) RETURNING *', [
        b.code,
        b.label,
      ]);
    }),
  );
  return result;
}

/** Bật/tắt bàn (khi không còn lượt mở). (thao tác 'tableStatus') */
export async function setActive(x: Context): Promise<any> {
  const { db, body: b, params: p } = x,
    o = db.operations;
  await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'tableStatus', async () => {
      await c.query('SELECT ma_id FROM buffet.ban_an WHERE ma_id=$1 FOR UPDATE', [p.tableId]);
      check(
        !(await one(
          c,
          "SELECT ma_id FROM buffet.luot_buffet WHERE ban_an_id=$1 AND trang_thai='open'",
          [p.tableId],
        )),
        'Bàn còn lượt đang mở',
      );
      const t = await one(
        c,
        'UPDATE buffet.ban_an SET dang_hoat_dong=$2 WHERE ma_id=$1 RETURNING *',
        [p.tableId, b.active],
      );
      check(t, 'Không thấy bàn', 404);
      return t;
    }),
  );
  return result;
}

/** CC02 · Kiểm tra mã QR bàn: bàn đang mở hay chưa. */
export async function checkEntry(x: UIContext): Promise<any> {
  const { db, params: p } = x,
    o = db.operations;
  const t = await one(
    o,
    "SELECT t.ma_id,t.ma,t.ten_ban,EXISTS(SELECT 1 FROM buffet.luot_buffet v WHERE v.ban_an_id=t.ma_id AND v.trang_thai='open') AS is_open FROM buffet.ban_an t WHERE t.ma=$1 AND t.dang_hoat_dong",
    [p.tableCode],
  );
  verifyTable(t, x.query.k);
  return {
    table: { code: t.code, label: t.label },
    entryState: t.is_open ? 'open' : 'not_open',
  };
}

/** QL32 · Danh sách bàn cho quản lý. */
export async function listForManager(x: UIContext): Promise<any> {
  const { db } = x,
    o = db.operations,
    pg = pagination(x);
  const result = await o.query(
    "SELECT t.ma_id,t.ma,t.ten_ban AS name,t.dang_hoat_dong,EXISTS(SELECT 1 FROM buffet.luot_buffet v WHERE v.ban_an_id=t.ma_id AND v.trang_thai='open') AS has_open_visit FROM buffet.ban_an t ORDER BY t.ma,t.ma_id LIMIT $1 OFFSET $2",
    [pg.limit + 1, pg.offset],
  );
  return page(x, result.rows);
}

/** QL31 · Đường dẫn QR cố định của bàn. */
export async function qrLink(x: UIContext): Promise<any> {
  const { db, params: p } = x,
    o = db.operations;
  const table = await one(
    o,
    'SELECT ma_id,ma FROM buffet.ban_an WHERE ma_id=$1 AND dang_hoat_dong',
    [p.tableId],
  );
  check(table, 'Table not found', 404);
  const url = new URL('/ban/' + encodeURIComponent(table.code), process.env.PUBLIC_WEB_URL);
  url.searchParams.set('k', tableKey(table.id));
  return { tableCode: table.code, url: url.href };
}

/** NV01 · Danh sách bàn kèm tình trạng phục vụ. */
export async function listForStaff(x: UIContext): Promise<any> {
  const { db } = x,
    o = db.operations,
    pg = pagination(x);
  const rows = (
    await o.query(
      `SELECT t.*,v.ma_id AS visit_id,v.han_goi_mon,
 (SELECT count(*)::int FROM buffet.don_goi_mon d WHERE d.luot_buffet_id=v.ma_id AND d.trang_thai='pending') AS pending_orders,
 (SELECT count(*)::int FROM buffet.yeu_cau_ho_tro h WHERE h.luot_buffet_id=v.ma_id AND h.trang_thai IN ('pending','accepted')) AS assistance_requests,
 (SELECT count(*)::int FROM buffet.yeu_cau_thanh_toan p WHERE p.luot_buffet_id=v.ma_id AND p.trang_thai='open') AS payment_requests,
 v.so_phut_goi_hien_tai,v.mo_luc,
 (SELECT count(*)::int FROM buffet.ve_khach k WHERE k.luot_buffet_id=v.ma_id AND k.huy_hieu_luc IS NULL) AS participants,
 (SELECT count(*)::int FROM buffet.ve_khach k WHERE k.luot_buffet_id=v.ma_id AND k.huy_hieu_luc IS NULL AND k.roi_di_luc IS NULL) AS remaining_guests,
 (SELECT count(*)::int FROM buffet.phien_thiet_bi d WHERE d.luot_buffet_id=v.ma_id AND d.thu_hoi_luc IS NULL) AS device_count
 FROM buffet.ban_an t LEFT JOIN buffet.luot_buffet v ON v.ban_an_id=t.ma_id AND v.trang_thai='open' WHERE ($1::text IS NULL OR t.ma ILIKE $1 OR t.ten_ban ILIKE $1) ORDER BY t.ma LIMIT $2 OFFSET $3`,
      [x.query.q ? '%' + x.query.q + '%' : null, pg.limit + 1, pg.offset],
    )
  ).rows;
  for (const row of rows) {
    const bill = row.visit_id
      ? await one(db.finance, 'SELECT trang_thai FROM buffet.hoa_don WHERE luot_buffet_id=$1', [
          row.visit_id,
        ])
      : null;
    row.hasNewGuestMessage = lastVisitMessage(row.visit_id)?.senderRole === 'guest';
    row.chatLastMessageAt = lastVisitMessage(row.visit_id)?.sentAt ?? null;
    row.remaining_portions = 0;
    if (row.visit_id) {
      const orders = (
        await o.query(
          "SELECT ma_id FROM buffet.don_goi_mon WHERE luot_buffet_id=$1 AND trang_thai='approved'",
          [row.visit_id],
        )
      ).rows;
      for (const order of orders) {
        const items = await itemProgress(o, order.id);
        row.remaining_portions += items.reduce(
          (sum, i) => sum + Math.max(0, i.approved_quantity - i.served - i.excluded_after),
          0,
        );
      }
    }
    row.state = !row.visit_id
      ? 'empty'
      : bill?.status === 'paid'
        ? 'paid'
        : bill?.status === 'checkout'
          ? 'checkout'
          : new Date(row.order_deadline).getTime() <= Date.now()
            ? 'expired'
            : 'serving';
  }
  return page(x, x.query.state ? rows.filter((r) => r.state === x.query.state) : rows);
}

/** NV02 · Chi tiết bàn và lượt đang mở. */
export async function detailForStaff(x: UIContext): Promise<any> {
  const { db, params: p } = x,
    o = db.operations;
  const t = await one(o, 'SELECT * FROM buffet.ban_an WHERE ma_id=$1', [p.tableId]);
  check(t, 'Không thấy bàn', 404);
  const v = await one(
    o,
    "SELECT ma_id FROM buffet.luot_buffet WHERE ban_an_id=$1 AND trang_thai='open'",
    [p.tableId],
  );
  return {
    table: t,
    visit: v ? await runOperation(x, 'visit', {}, { visitId: v.id }) : null,
  };
}

/** KH01 · Bàn đang hoạt động theo mã bàn (để kiểm tra khóa QR trước khi vào bàn). */
export async function findActiveByCode(db: Databases, code: unknown) {
  return one(db.operations, 'SELECT ma_id FROM buffet.ban_an WHERE ma=$1 AND dang_hoat_dong', [
    typeof code === 'string' ? code.slice(0, 81) : null,
  ]);
}
