// =============================================================================
// MODEL · Đơn gọi món: tạo, sửa, hủy, duyệt, giao, loại phần.
// Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View.
// =============================================================================
import { z } from 'zod';
import { check } from '../utils/errors.js';
import { etag } from '../utils/etag.js';
import { obj, reason, text, uid } from '../validators/ui.js';
import type { Connection } from './db.js';
import { one } from './db.js';
import type { Context, UIContext } from './shared/context.js';
import {
  assertMutable,
  lockOwnVisit,
  match,
  ownVisit,
  page,
  pagination,
  paymentRequested,
  receipt,
  resolveVisitId,
} from './shared/context.js';

import { runOperation } from './shared/run.js';

/** Tiến độ từng dòng món của đơn: đã giao (tính cả sửa lượng giao), đã loại sau duyệt. */
export async function itemProgress(c: Connection, orderId: string) {
  return (
    await c.query(
      `SELECT i.*,
 COALESCE((SELECT sum(COALESCE((SELECT sc.so_phan_sau FROM buffet.hieu_chinh_luong_giao sc WHERE sc.lan_giao_mon_id=d.ma_id ORDER BY lan_hieu_chinh DESC LIMIT 1),d.so_luong)) FROM buffet.lan_giao_mon d WHERE d.chi_tiet_don_mon_id=i.ma_id),0)::int AS served,
 COALESCE((SELECT sum(e.so_luong) FROM buffet.phan_mon_bi_loai e WHERE e.chi_tiet_don_mon_id=i.ma_id AND e.giai_doan_duyet='after_approval'),0)::int AS excluded_after
 FROM buffet.chi_tiet_don_mon i WHERE don_goi_mon_id=$1 ORDER BY so_dong`,
      [orderId],
    )
  ).rows;
}

/** Đơn đã giao / loại đủ mọi phần được duyệt thì chuyển sang "đã lên đủ món". */
export async function finishOrder(c: Connection, orderId: string) {
  const items = await itemProgress(c, orderId);
  if (items.every((i) => i.served + i.excluded_after === i.approved_quantity))
    await c.query(
      "UPDATE buffet.don_goi_mon SET trang_thai='completed',hoan_tat_luc=clock_timestamp() WHERE ma_id=$1 AND trang_thai='approved'",
      [orderId],
    );
}

/** Số đơn còn chờ duyệt hoặc chưa giao xong của lượt. */
export async function unsettled(c: Connection, visitId: string) {
  return Number(
    (await one(
      c,
      "SELECT count(*)::int AS n FROM buffet.don_goi_mon WHERE luot_buffet_id=$1 AND trang_thai IN ('pending','approved')",
      [visitId],
    ))!.n,
  );
}

/** Đơn của lượt (API cũ). (thao tác 'orders') */
export async function listByVisit(x: Context): Promise<any> {
  const { db, params: p } = x,
    o = db.operations;
  ownVisit(x);
  const page = [x.query.limit, x.query.offset];
  const orders = (
    await o.query(
      'SELECT * FROM buffet.don_goi_mon WHERE luot_buffet_id=$1 ORDER BY nhan_don_luc DESC LIMIT $2 OFFSET $3',
      [p.visitId, ...page],
    )
  ).rows;
  for (const order of orders) order.items = await itemProgress(o, order.id);
  return orders;
}

/** Tạo đơn gọi món. (thao tác 'createOrder') */
export async function create(x: Context): Promise<any> {
  const { db, body: b, actor: a } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'createOrder', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      await lockOwnVisit(c, x, visitId);
      await assertMutable(x, c, visitId, true);
      check(
        new Set(b.items.map((i: any) => i.dishId)).size === b.items.length,
        'Không lặp món trong đơn',
        400,
      );
      const dishes = (
        await db.management.query(
          `SELECT d.* FROM buffet.mon_an d JOIN buffet.nhom_mon g ON g.ma_id=d.nhom_mon_id WHERE d.ma_id=ANY($1::uuid[]) AND d.dang_hoat_dong AND d.con_mon AND g.dang_hoat_dong`,
          [b.items.map((i: any) => i.dishId)],
        )
      ).rows;
      check(dishes.length === b.items.length, 'Có món đã hết hoặc ngừng bán');
      for (const i of b.items)
        check(
          String(dishes.find((d) => d.id === i.dishId)!.content_version) === i.contentVersion,
          'Nội dung món đã đổi, cần tải lại menu',
        );
      const order = (await one(
        c,
        'INSERT INTO buffet.don_goi_mon(luot_buffet_id,phien_thiet_bi_tao_id,ghi_chu,nhan_don_luc) VALUES($1,$2,$3,clock_timestamp()) RETURNING *',
        [visitId, a.id, b.note],
      ))!;
      for (const [idx, i] of b.items.entries()) {
        const d = dishes.find((d) => d.id === i.dishId)!;
        await c.query(
          `INSERT INTO buffet.chi_tiet_don_mon(don_goi_mon_id,luot_buffet_id,mon_an_id,so_dong,ten_mon_chup_luc_dat,quy_cach_phan_chup_luc_dat,phien_ban_noi_dung_chup_luc_dat,so_phan_khach_dat,ghi_chu) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            order.id,
            visitId,
            d.id,
            idx + 1,
            d.name,
            d.portion_spec,
            d.content_version,
            i.quantity,
            i.note,
          ],
        );
      }

      return order;
    }),
  );
  return result;
}

/** Khách hủy đơn chưa duyệt của chính máy mình. (thao tác 'cancelOrder') */
export async function cancelByGuest(x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'cancelOrder', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      await lockOwnVisit(c, x, visitId);
      check(
        !(await paymentRequested(c, visitId)),
        'Lượt đã yêu cầu thanh toán',
        409,
        'PAYMENT_REQUESTED',
      );
      const order = await one(c, 'SELECT * FROM buffet.don_goi_mon WHERE ma_id=$1 FOR UPDATE', [
        p.orderId,
      ]);
      check(order && order.status === 'pending', 'Chỉ hủy đơn chưa duyệt');
      check(order.creator_session_id === a.id, 'Chỉ máy tạo đơn được hủy', 403);
      return one(
        c,
        "UPDATE buffet.don_goi_mon SET trang_thai='cancelled',huy_luc=clock_timestamp(),phien_thiet_bi_huy_id=$2,ly_do_huy=$3 WHERE ma_id=$1 RETURNING *",
        [p.orderId, a.id, b.reason],
      );
    }),
  );
  return result;
}

/** Duyệt số phần, tạo phiếu bếp. (thao tác 'approve') */
export async function approve(x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'approve', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      await lockOwnVisit(c, x, visitId);
      const order = await one(c, 'SELECT * FROM buffet.don_goi_mon WHERE ma_id=$1 FOR UPDATE', [
        p.orderId,
      ]);
      check(order?.status === 'pending', 'Đơn không còn chờ duyệt');
      const items = (
        await c.query('SELECT * FROM buffet.chi_tiet_don_mon WHERE don_goi_mon_id=$1 FOR UPDATE', [
          p.orderId,
        ])
      ).rows;
      check(
        b.items.length === items.length &&
          new Set(b.items.map((i: any) => i.itemId)).size === items.length,
        'Cần quyết định đúng mỗi dòng một lần',
        400,
      );
      let total = 0;
      for (const i of items) {
        const d = b.items.find((r: any) => r.itemId === i.id);
        check(d && d.quantity <= i.requested_quantity, 'Lượng duyệt không hợp lệ', 400);
        total += d.quantity;
        await c.query('UPDATE buffet.chi_tiet_don_mon SET so_phan_duyet=$2 WHERE ma_id=$1', [
          i.id,
          d.quantity,
        ]);
        if (d.quantity < i.requested_quantity) {
          check(d.reason, 'Phần bị loại cần lý do', 400);
          await c.query(
            "INSERT INTO buffet.phan_mon_bi_loai(chi_tiet_don_mon_id,giai_doan_duyet,so_luong,ly_do,nguoi_ghi_nhan_id) VALUES($1,'before_approval',$2,$3,$4)",
            [i.id, i.requested_quantity - d.quantity, d.reason, a.id],
          );
        }
      }

      for (const dishId of b.soldOutDishIds ?? []) {
        check(
          items.some((i) => i.dish_id === dishId),
          'Món đánh dấu hết không thuộc đơn',
          400,
        );
        await c.query(
          'INSERT INTO buffet.hang_doi_cap_nhat_mon(mon_an_id,con_mon,nhan_vien_id) VALUES($1,false,$2)',
          [dishId, a.id],
        );
      }

      const status = total ? 'approved' : 'rejected';
      await c.query(
        'UPDATE buffet.don_goi_mon SET trang_thai=$2,quyet_dinh_luc=clock_timestamp(),nguoi_quyet_dinh_id=$3 WHERE ma_id=$1',
        [order.id, status, a.id],
      );
      if (total) {
        const printer = await one(
          c,
          'SELECT ma_id FROM buffet.may_in WHERE dang_hoat_dong ORDER BY tao_luc LIMIT 1',
        );
        check(printer, 'Cần cấu hình máy in, có thể dùng simulation');
        await c.query(
          "INSERT INTO buffet.cong_viec_in(don_goi_mon_id,may_in_id,loai_tai_lieu,noi_dung_in_chup_luc_tao_json,nguoi_yeu_cau_id) VALUES($1,$2,'kitchen_ticket',$3,$4)",
          [
            order.id,
            printer.id,
            JSON.stringify({
              orderId: order.id,
              visitId,
              notes: order.note,
              items: b.items
                .filter((i: any) => i.quantity > 0)
                .map((i: any) => {
                  const row = items.find((r) => r.id === i.itemId)!;
                  return {
                    name: row.dish_name_snapshot,
                    portion: row.portion_spec_snapshot,
                    quantity: i.quantity,
                    note: row.note,
                  };
                }),
            }),
            a.id,
          ],
        );
      }

      return { id: order.id, status };
    }),
  );
  return result;
}

/** Ghi một lần giao món. (thao tác 'serve') */
export async function serve(x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'serve', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      await lockOwnVisit(c, x, visitId);
      await assertMutable(x, c, visitId);
      let delivery: any;
      const item = await one(c, 'SELECT * FROM buffet.chi_tiet_don_mon WHERE ma_id=$1 FOR UPDATE', [
        delivery?.order_item_id ?? p.itemId,
      ]);
      check(item, 'Không thấy dòng món', 404);
      const order = await one(c, 'SELECT * FROM buffet.don_goi_mon WHERE ma_id=$1 FOR UPDATE', [
        item.order_id,
      ]);
      check(order && ['approved', 'completed'].includes(order.status), 'Đơn chưa duyệt');
      const progress = (await itemProgress(c, order.id)).find((i) => i.id === item.id)!;
      check(
        progress.served + progress.excluded_after + b.quantity <= item.approved_quantity,
        'Vượt lượng còn phải giao',
      );
      await c.query(
        'INSERT INTO buffet.lan_giao_mon(chi_tiet_don_mon_id,so_luong,giao_luc,nhan_vien_id) VALUES($1,$2,COALESCE($4::timestamptz,clock_timestamp()),$3)',
        [item.id, b.quantity, a.id, b.servedAt ?? b.paperOccurredAt ?? null],
      );
      await finishOrder(c, order.id);
      return { orderId: order.id, items: await itemProgress(c, order.id) };
    }),
  );
  return result;
}

/** Loại phần đã duyệt chưa giao. (thao tác 'exclude') */
export async function exclude(x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'exclude', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      await lockOwnVisit(c, x, visitId);
      await assertMutable(x, c, visitId);
      let delivery: any;
      const item = await one(c, 'SELECT * FROM buffet.chi_tiet_don_mon WHERE ma_id=$1 FOR UPDATE', [
        delivery?.order_item_id ?? p.itemId,
      ]);
      check(item, 'Không thấy dòng món', 404);
      const order = await one(c, 'SELECT * FROM buffet.don_goi_mon WHERE ma_id=$1 FOR UPDATE', [
        item.order_id,
      ]);
      check(order && ['approved', 'completed'].includes(order.status), 'Đơn chưa duyệt');
      const progress = (await itemProgress(c, order.id)).find((i) => i.id === item.id)!;
      check(
        progress.served + progress.excluded_after + b.quantity <= item.approved_quantity,
        'Vượt lượng còn phải giao',
      );
      await c.query(
        "INSERT INTO buffet.phan_mon_bi_loai(chi_tiet_don_mon_id,giai_doan_duyet,so_luong,ly_do,nguoi_ghi_nhan_id) VALUES($1,'after_approval',$2,$3,$4)",
        [item.id, b.quantity, b.reason, a.id],
      );
      if (b.markDishUnavailable)
        await c.query(
          'INSERT INTO buffet.hang_doi_cap_nhat_mon(mon_an_id,con_mon,nhan_vien_id) VALUES($1,false,$2)',
          [item.dish_id, a.id],
        );
      await finishOrder(c, order.id);
      return { orderId: order.id, items: await itemProgress(c, order.id) };
    }),
  );
  return result;
}

/** Sửa lượng giao ghi nhầm. (thao tác 'correctServing') */
export async function correctServing(x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'correctServing', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      await lockOwnVisit(c, x, visitId);
      await assertMutable(x, c, visitId);
      let delivery: any;
      delivery = await one(c, 'SELECT * FROM buffet.lan_giao_mon WHERE ma_id=$1 FOR UPDATE', [
        p.deliveryId,
      ]);
      const item = await one(c, 'SELECT * FROM buffet.chi_tiet_don_mon WHERE ma_id=$1 FOR UPDATE', [
        delivery?.order_item_id ?? p.itemId,
      ]);
      check(item, 'Không thấy dòng món', 404);
      const order = await one(c, 'SELECT * FROM buffet.don_goi_mon WHERE ma_id=$1 FOR UPDATE', [
        item.order_id,
      ]);
      check(order && ['approved', 'completed'].includes(order.status), 'Đơn chưa duyệt');
      const progress = (await itemProgress(c, order.id)).find((i) => i.id === item.id)!;
      const prev = await one(
        c,
        'SELECT * FROM buffet.hieu_chinh_luong_giao WHERE lan_giao_mon_id=$1 ORDER BY lan_hieu_chinh DESC LIMIT 1',
        [delivery.id],
      );
      const old = prev?.quantity_after ?? delivery.quantity;
      if (b.expectedQuantityBefore !== undefined)
        check(old === b.expectedQuantityBefore, 'Số lượng trước đã đổi');
      check(old !== b.quantity, 'Không thay đổi số lượng');
      check(
        progress.served - old + b.quantity + progress.excluded_after <= item.approved_quantity,
        'Vượt lượng cần giao',
      );
      await c.query(
        `INSERT INTO buffet.hieu_chinh_luong_giao(lan_giao_mon_id,lan_hieu_chinh,so_phan_truoc,so_phan_sau,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6)`,
        [delivery.id, (prev?.correction_no ?? 0) + 1, old, b.quantity, b.reason, a.id],
      );
      await c.query(
        "UPDATE buffet.don_goi_mon SET trang_thai='approved',hoan_tat_luc=NULL WHERE ma_id=$1",
        [order.id],
      );
      await finishOrder(c, order.id);
      return { orderId: order.id, items: await itemProgress(c, order.id) };
    }),
  );
  return result;
}

/** NV17 · Hàng chờ / danh sách đơn. */
export async function listForStaff(x: UIContext): Promise<any> {
  const { db } = x,
    o = db.operations,
    pg = pagination(x);
  const status = x.query.status ?? null;
  check(
    !status || ['pending', 'approved', 'completed', 'rejected', 'cancelled'].includes(status),
    'status không hợp lệ',
    400,
  );
  const rows = (
    await o.query(
      `SELECT m.*,d.ten_khach ${', d.ma_id AS device_session_id,d.so_dien_thoai'} FROM buffet.don_goi_mon m LEFT JOIN buffet.phien_thiet_bi d ON d.ma_id=m.phien_thiet_bi_tao_id WHERE ($1::uuid IS NULL OR m.luot_buffet_id=$1) AND ($2::text IS NULL OR m.trang_thai=$2) AND ($5::uuid IS NULL OR m.phien_thiet_bi_tao_id=$5) ORDER BY m.nhan_don_luc ${x.query.sort === 'receivedAt asc' ? 'ASC' : 'DESC'},m.ma_id LIMIT $3 OFFSET $4`,
      [x.query.visitId ?? null, status, pg.limit + 1, pg.offset, x.query.deviceSessionId ?? null],
    )
  ).rows;
  for (const r of rows) r.items = await itemProgress(o, r.id);
  return page(x, rows);
}

/** KH04 · Đơn của cả bàn. */
export async function listForGuest(x: UIContext): Promise<any> {
  const { db, actor: a } = x,
    o = db.operations,
    pg = pagination(x);
  const status = x.query.status ?? null;
  check(
    !status || ['pending', 'approved', 'completed', 'rejected', 'cancelled'].includes(status),
    'status không hợp lệ',
    400,
  );
  const rows = (
    await o.query(
      `SELECT m.*,d.ten_khach ${''} FROM buffet.don_goi_mon m LEFT JOIN buffet.phien_thiet_bi d ON d.ma_id=m.phien_thiet_bi_tao_id WHERE ($1::uuid IS NULL OR m.luot_buffet_id=$1) AND ($2::text IS NULL OR m.trang_thai=$2) AND ($5::uuid IS NULL OR m.phien_thiet_bi_tao_id=$5) ORDER BY m.nhan_don_luc ${x.query.sort === 'receivedAt asc' ? 'ASC' : 'DESC'},m.ma_id LIMIT $3 OFFSET $4`,
      [a.visitId, status, pg.limit + 1, pg.offset, null],
    )
  ).rows;
  for (const r of rows) r.items = await itemProgress(o, r.id);
  return page(x, rows);
}

/** NV18 · Chi tiết đơn + lịch sử giao. */
export async function detailForStaff(x: UIContext): Promise<any> {
  const { db, params: p } = x,
    o = db.operations;
  const order = await one(o, 'SELECT * FROM buffet.don_goi_mon WHERE ma_id=$1', [p.orderId]);
  check(order && true, 'Không thấy đơn', 404);
  const items = await itemProgress(o, order.id);
  const device = order.creator_session_id
    ? await one(
        o,
        'SELECT ma_id,ten_khach,so_dien_thoai FROM buffet.phien_thiet_bi WHERE ma_id=$1',
        [order.creator_session_id],
      )
    : null;
  return {
    order: {
      ...order,
      guest_name: device?.guest_name ?? null,
      ...{ deviceSessionId: device?.id ?? null, phoneNumber: device?.phone_number ?? null },
    },
    etag: etag({ order, items }),
    items,
    ...{
      deliveries: (
        await o.query(
          'SELECT d.ma_id,d.chi_tiet_don_mon_id,d.giao_luc,d.so_luong,COALESCE((SELECT so_phan_sau FROM buffet.hieu_chinh_luong_giao c WHERE c.lan_giao_mon_id=d.ma_id ORDER BY lan_hieu_chinh DESC LIMIT 1),d.so_luong) AS effective_quantity FROM buffet.lan_giao_mon d JOIN buffet.chi_tiet_don_mon i ON i.ma_id=d.chi_tiet_don_mon_id WHERE i.don_goi_mon_id=$1 ORDER BY d.giao_luc',
          [order.id],
        )
      ).rows,
    },
    exclusions: (
      await o.query(
        'SELECT e.* FROM buffet.phan_mon_bi_loai e JOIN buffet.chi_tiet_don_mon i ON i.ma_id=e.chi_tiet_don_mon_id WHERE i.don_goi_mon_id=$1',
        [order.id],
      )
    ).rows,
  };
}

/** KH06 · Chi tiết một đơn của bàn. */
export async function detailForGuest(x: UIContext): Promise<any> {
  const { db, params: p, actor: a } = x,
    o = db.operations;
  const order = await one(o, 'SELECT * FROM buffet.don_goi_mon WHERE ma_id=$1', [p.orderId]);
  check(order && order.visit_id === a.visitId, 'Không thấy đơn', 404);
  const items = await itemProgress(o, order.id);
  const device = order.creator_session_id
    ? await one(
        o,
        'SELECT ma_id,ten_khach,so_dien_thoai FROM buffet.phien_thiet_bi WHERE ma_id=$1',
        [order.creator_session_id],
      )
    : null;
  return {
    order: {
      ...order,
      guest_name: device?.guest_name ?? null,
      ...{},
    },
    etag: etag({ order, items }),
    items,
    ...{},
    exclusions: (
      await o.query(
        'SELECT e.* FROM buffet.phan_mon_bi_loai e JOIN buffet.chi_tiet_don_mon i ON i.ma_id=e.chi_tiet_don_mon_id WHERE i.don_goi_mon_id=$1',
        [order.id],
      )
    ).rows,
  };
}

/** KH13 · Khách sửa đơn đang chờ. */
export async function editByGuest(x: UIContext): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  const data = obj({
    items: z
      .array(
        obj({
          orderItemId: uid,
          quantity: z.number().int().positive().max(2147483647),
          note: z.string().max(500).default(''),
        }),
      )
      .min(1)
      .max(500),
    note: z.string().max(1000).default(''),
  }).parse(b);
  check(
    new Set(data.items.map((i) => i.orderItemId)).size === data.items.length,
    'Lặp dòng món',
    422,
  );
  return o.transaction((c) =>
    receipt(c, x, 'ui:KH13', async () => {
      await assertMutable(x, c, a.visitId!, true);
      const order = await one(c, 'SELECT * FROM buffet.don_goi_mon WHERE ma_id=$1 FOR UPDATE', [
        p.orderId,
      ]);
      check(order && order.visit_id === a.visitId, 'Đơn không thuộc lượt bàn', 404);
      check(order.status === 'pending', 'Chỉ sửa đơn đang chờ', 409, 'ORDER_NOT_PENDING');
      const items = await itemProgress(c, order.id);
      match(x, { order, items });
      check(
        data.items.every((i) => items.some((row) => row.id === i.orderItemId)),
        'Chỉ sửa các dòng món gốc',
        422,
      );
      for (const item of data.items) {
        const old = items.find((row) => row.id === item.orderItemId)!;
        if (item.quantity > old.requested_quantity) {
          const dish = await one(
            db.management,
            'SELECT d.* FROM buffet.mon_an d JOIN buffet.nhom_mon g ON g.ma_id=d.nhom_mon_id WHERE d.ma_id=$1 AND d.dang_hoat_dong AND g.dang_hoat_dong AND d.con_mon',
            [old.dish_id],
          );
          check(
            dish && String(dish.content_version) === String(old.dish_content_version_snapshot),
            'Món đã hết hoặc nội dung thay đổi; không tăng phần',
            409,
          );
        }
      }
      for (const i of data.items)
        await c.query(
          'UPDATE buffet.chi_tiet_don_mon SET so_phan_khach_dat=$2,ghi_chu=$3 WHERE ma_id=$1',
          [i.orderItemId, i.quantity, i.note],
        );
      await c.query(
        'DELETE FROM buffet.chi_tiet_don_mon WHERE don_goi_mon_id=$1 AND NOT(ma_id=ANY($2::uuid[]))',
        [order.id, data.items.map((i) => i.orderItemId)],
      );
      const changed = await one(
        c,
        'UPDATE buffet.don_goi_mon SET ghi_chu=$2 WHERE ma_id=$1 RETURNING *',
        [order.id, data.note],
      );
      const after = await itemProgress(c, order.id);
      await c.query(
        'INSERT INTO buffet.hieu_chinh_don_cho(don_goi_mon_id,phien_thiet_bi_id,truoc_json,sau_json) VALUES($1,$2,$3,$4)',
        [
          order.id,
          a.id,
          JSON.stringify({ order, items }),
          JSON.stringify({ order: changed, items: after }),
        ],
      );
      return { order: changed, items: after, etag: etag({ order: changed, items: after }) };
    }),
  );
}

/** KH05 · Khách gửi giỏ món thành đơn. */
export async function createByGuest(x: UIContext): Promise<any> {
  const { body: b, actor: a } = x;
  return runOperation(
    x,
    'createOrder',
    {
      note: b.note ?? '',
      items: z
        .array(
          obj({
            dishId: uid,
            quantity: z.number().int().positive().max(2147483647),
            contentVersion: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
            note: z.string().max(500).nullable().optional(),
          }),
        )
        .min(1)
        .parse(b.items)
        .map((i) => ({ ...i, contentVersion: String(i.contentVersion), note: i.note ?? '' })),
    },
    { visitId: a.visitId },
  );
}

/** KH07 · Khách hủy đơn chờ của mình. */
export async function cancelFromGuest(x: UIContext): Promise<any> {
  const { body: b } = x;
  return runOperation(x, 'cancelOrder', { reason: b.reason ?? 'Khách hủy đơn' });
}

/** NV19 · Duyệt / duyệt một phần / từ chối đơn. */
export async function decide(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    o = db.operations;
  const data = obj({
    items: z
      .array(
        obj({
          orderItemId: uid,
          approvedQuantity: z.number().int().min(0),
          excludedQuantity: z.number().int().min(0),
          exclusionReason: text.optional(),
        }),
      )
      .min(1),
    soldOutDishIds: z.array(uid).default([]),
    note: z.string().optional(),
  }).parse(b);
  const original = await itemProgress(o, p.orderId!);
  for (const item of data.items) {
    const row = original.find((r) => r.id === item.orderItemId);
    check(
      row && item.approvedQuantity + item.excludedQuantity === row.requested_quantity,
      'Tổng duyệt và loại phải bằng lượng khách đặt',
    );
  }
  return runOperation(x, 'approve', {
    items: data.items.map((i) => ({
      itemId: i.orderItemId,
      quantity: i.approvedQuantity,
      reason: i.exclusionReason,
    })),
    soldOutDishIds: data.soldOutDishIds,
  });
}

/** NV20 · Nhân viên hủy đơn chờ. */
export async function cancelByStaff(x: UIContext): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  return o.transaction((c) =>
    receipt(c, x, 'ui:NV20', async () => {
      reason.parse(b);
      const order = await one(c, 'SELECT * FROM buffet.don_goi_mon WHERE ma_id=$1', [p.orderId]);
      check(order, 'Không thấy đơn', 404);
      await assertMutable(x, c, order.visit_id);
      const result = await one(
        c,
        "UPDATE buffet.don_goi_mon SET trang_thai='cancelled',huy_luc=clock_timestamp(),nhan_vien_huy_id=$2,ly_do_huy=$3 WHERE ma_id=$1 AND trang_thai='pending' RETURNING *",
        [order.id, a.id, b.reason],
      );
      check(result, 'Chỉ hủy đơn chờ');
      return result;
    }),
  );
}

/** NV21 · Loại phần chưa giao. */
export async function excludeItem(x: UIContext): Promise<any> {
  const { body: b, params: p } = x;
  const data = obj({
    quantity: z.number().int().positive(),
    reason: text,
    kind: z.enum(['unavailable', 'customer_cancel_unprepared']),
    kitchenChecked: z.literal(true),
    unpreparedQuantityConfirmed: z.number().int().min(0).optional(),
    markDishUnavailable: z.boolean().optional(),
  }).parse(b);
  if (data.kind === 'customer_cancel_unprepared')
    check(
      (data.unpreparedQuantityConfirmed ?? 0) >= data.quantity,
      'Cần xác nhận đủ phần chưa chế biến',
      422,
    );
  return runOperation(
    x,
    'exclude',
    {
      quantity: data.quantity,
      reason: data.reason,
      markDishUnavailable: data.markDishUnavailable,
    },
    { itemId: p.orderItemId },
  );
}

/** NV24 · Ghi phần đã giao. */
export async function recordDelivery(x: UIContext): Promise<any> {
  const { body: b, params: p } = x;
  return runOperation(
    x,
    'serve',
    obj({
      quantity: z.number().int().positive(),
      servedAt: z.string().datetime({ offset: true }).optional(),
    }).parse(b),
    { itemId: p.orderItemId },
  );
}

/** NV25 · Sửa lượng giao ghi nhầm. */
export async function correctDelivery(x: UIContext): Promise<any> {
  const { body: b } = x;
  return runOperation(x, 'correctServing', {
    quantity: b.correctedQuantity ?? b.quantity,
    reason: b.reason,
    expectedQuantityBefore: b.expectedQuantityBefore,
  });
}
