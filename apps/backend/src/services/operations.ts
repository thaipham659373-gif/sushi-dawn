import { clearVisitChat } from './visit-chat.js';
import type { Context } from './context.js';
import { assertMutable, lockVisit, paymentRequested, receipt } from './context.js';
import type { Connection } from '../repositories/database.js';
import { one } from '../repositories/database.js';
import { check } from '../utils/errors.js';
import { ownVisit } from '../middlewares/auth.js';
export function policyRate(v: any, kind: string, minutes: number, age: string): string {
  const r = v.policy_snapshot.rates.find(
    (r: any) => r.rate_kind === kind && r.duration_minutes === minutes && r.age_category === age,
  );
  check(r, 'Thiếu mức giá trong snapshot');
  return String(r.amount_vnd);
}
async function addTickets(c: Connection, v: any, b: any, actorId: string) {
  let no = Number(
    (await one(
      c,
      'SELECT COALESCE(max(so_ve),0) AS n FROM buffet.ve_khach WHERE luot_buffet_id=$1',
      [v.id],
    ))!.n,
  );
  const result = [];
  for (const age of ['adult', 'child'])
    for (let i = 0; i < b[age === 'adult' ? 'adultCount' : 'childCount']; i++)
      result.push(
        await one(
          c,
          `INSERT INTO buffet.ve_khach(luot_buffet_id,so_ve,nhom_tuoi,goi_ban_dau_phut,tien_ve_ban_dau_vnd,tham_gia_luc,nguoi_ghi_nhan_id) VALUES($1,$2,$3,$4,$5,COALESCE($7::timestamptz,clock_timestamp()),$6) RETURNING *`,
          [
            v.id,
            ++no,
            age,
            v.current_package_minutes,
            policyRate(v, 'package', v.current_package_minutes, age),
            actorId,
            b.paperOccurredAt ?? null,
          ],
        ),
      );
  return result;
}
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
async function finishOrder(c: Connection, orderId: string) {
  const items = await itemProgress(c, orderId);
  if (items.every((i) => i.served + i.excluded_after === i.approved_quantity))
    await c.query(
      "UPDATE buffet.don_goi_mon SET trang_thai='completed',hoan_tat_luc=clock_timestamp() WHERE ma_id=$1 AND trang_thai='approved'",
      [orderId],
    );
}
export async function unsettled(c: Connection, visitId: string) {
  return Number(
    (await one(
      c,
      "SELECT count(*)::int AS n FROM buffet.don_goi_mon WHERE luot_buffet_id=$1 AND trang_thai IN ('pending','approved')",
      [visitId],
    ))!.n,
  );
}
export async function operations(op: string, x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  if (
    [
      'tables',
      'visits',
      'devices',
      'orders',
      'visit',
      'tickets',
      'paymentRequests',
      'history',
    ].includes(op)
  ) {
    ownVisit(x);
    const page = [x.query.limit, x.query.offset];
    if (op === 'tables')
      return (
        await o.query(
          `SELECT t.*,v.ma_id AS luot_buffet_id,v.han_goi_mon FROM buffet.ban_an t LEFT JOIN buffet.luot_buffet v ON v.ban_an_id=t.ma_id AND v.trang_thai='open' ORDER BY t.ma LIMIT $1 OFFSET $2`,
          page,
        )
      ).rows;
    if (op === 'visits')
      return (
        await o.query(
          'SELECT * FROM buffet.luot_buffet ORDER BY mo_luc DESC LIMIT $1 OFFSET $2',
          page,
        )
      ).rows;
    if (op === 'visit') {
      const v = await one(
        o,
        'SELECT ma_id,ban_an_id,trang_thai,so_phut_goi_hien_tai,mo_luc,han_goi_mon,dong_luc FROM buffet.luot_buffet WHERE ma_id=$1',
        [p.visitId],
      );
      check(v, 'Không thấy lượt', 404);
      return v;
    }
    if (op === 'tickets')
      return (
        await o.query(
          'SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1 ORDER BY so_ve LIMIT $2 OFFSET $3',
          [p.visitId, ...page],
        )
      ).rows;
    if (op === 'devices')
      return (
        await o.query(
          'SELECT ma_id,luot_buffet_id,tham_gia_luc,truy_cap_gan_nhat_luc,thu_hoi_luc,ly_do_thu_hoi FROM buffet.phien_thiet_bi WHERE luot_buffet_id=$1 ORDER BY tham_gia_luc DESC LIMIT $2 OFFSET $3',
          [p.visitId, ...page],
        )
      ).rows;
    if (op === 'paymentRequests')
      return (
        await o.query(
          'SELECT * FROM buffet.yeu_cau_thanh_toan WHERE luot_buffet_id=$1 ORDER BY yeu_cau_luc DESC LIMIT $2 OFFSET $3',
          [p.visitId, ...page],
        )
      ).rows;
    if (op === 'history')
      return {
        guestCorrections: (
          await o.query(
            'SELECT * FROM buffet.hieu_chinh_so_khach WHERE luot_buffet_id=$1 ORDER BY ghi_nhan_luc DESC LIMIT $2 OFFSET $3',
            [p.visitId, ...page],
          )
        ).rows,
        timeChanges: (
          await o.query(
            'SELECT * FROM buffet.thay_doi_thoi_gian WHERE luot_buffet_id=$1 ORDER BY xac_nhan_luc DESC LIMIT $2 OFFSET $3',
            [p.visitId, ...page],
          )
        ).rows,
      };
    const orders = (
      await o.query(
        'SELECT * FROM buffet.don_goi_mon WHERE luot_buffet_id=$1 ORDER BY nhan_don_luc DESC LIMIT $2 OFFSET $3',
        [p.visitId, ...page],
      )
    ).rows;
    for (const order of orders) order.items = await itemProgress(o, order.id);
    return orders;
  }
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
  const result = await o.transaction((c) =>
    receipt(c, x, op, async () => {
      if (op === 'createTable')
        return one(c, 'INSERT INTO buffet.ban_an(ma,ten_ban) VALUES($1,$2) RETURNING *', [
          b.code,
          b.label,
        ]);
      if (op === 'tableStatus') {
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
      }
      if (op === 'openVisit') {
        const table = await one(
          c,
          'SELECT * FROM buffet.ban_an WHERE ma_id=$1 AND dang_hoat_dong FOR UPDATE',
          [p.tableId],
        );
        check(table, 'Bàn không hoạt động', 404);
        check(
          !(await one(
            c,
            "SELECT ma_id FROM buffet.luot_buffet WHERE ban_an_id=$1 AND trang_thai='open'",
            [p.tableId],
          )),
          'Bàn đã có lượt mở',
        );
        const snapshot = await db.management.transaction(async (mc) => {
          await mc.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
          const policy = await one(
            mc,
            "SELECT * FROM buffet.phien_ban_chinh_sach WHERE trang_thai IN ('published','retired') AND hieu_luc_tu_luc<=COALESCE($1::timestamptz,now()) AND ($1::timestamptz IS NULL OR cong_bo_luc<=$1) ORDER BY hieu_luc_tu_luc DESC,ma_id LIMIT 1",
            [b.paperOccurredAt ?? null],
          );
          check(policy, 'Chưa có chính sách đã công bố');
          policy.rates = (
            await mc.query(
              'SELECT * FROM buffet.muc_gia_chinh_sach WHERE phien_ban_chinh_sach_id=$1',
              [policy.id],
            )
          ).rows;
          policy.promotions = (
            await mc.query(
              'SELECT * FROM buffet.khuyen_mai_chinh_sach WHERE phien_ban_chinh_sach_id=$1',
              [policy.id],
            )
          ).rows;
          return policy;
        });
        const now = b.paperOccurredAt ? new Date(b.paperOccurredAt) : new Date(),
          holiday = snapshot.promotions.some(
            (r: any) => now >= new Date(r.starts_at) && now < new Date(r.ends_at),
          );
        const v = (await one(
          c,
          `INSERT INTO buffet.luot_buffet(ban_an_id,phien_ban_chinh_sach_id,anh_chup_chinh_sach,du_dieu_kien_le_khi_mo,so_phut_goi_hien_tai,mo_luc,han_goi_mon,nguoi_mo_id,nguon_ghi_nhan,ma_doi_chieu_giay) VALUES($1,$2,$3,$4,$5,$6,$7,$8,CASE WHEN $9::text IS NULL THEN 'live' ELSE 'paper' END,$9) RETURNING *`,
          [
            p.tableId,
            snapshot.id,
            JSON.stringify(snapshot),
            holiday,
            b.packageMinutes,
            now,
            new Date(+now + b.packageMinutes * 60000),
            a.id,
            b.paperReference ?? null,
          ],
        ))!;
        return { visit: v, tickets: await addTickets(c, v, b, a.id) };
      }
      check(visitId, 'Không thấy tài nguyên', 404);
      const v = await lockVisit(c, visitId, op !== 'closeVisit');
      if (op === 'closeVisit' && v.status === 'closed') return v;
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
      if (op === 'addGuests') {
        await assertMutable(x, c, visitId);
        return addTickets(c, v, b, a.id);
      }
      if (op === 'depart') {
        check(new Set(b.ticketIds).size === b.ticketIds.length, 'Vé bị trùng', 400);
        const tickets = (
          await c.query(
            'SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1 AND ma_id=ANY($2::uuid[]) AND huy_hieu_luc IS NULL AND roi_di_luc IS NULL FOR UPDATE',
            [visitId, b.ticketIds],
          )
        ).rows;
        check(tickets.length === b.ticketIds.length, 'Có vé không hợp lệ');
        await c.query(
          'UPDATE buffet.ve_khach SET roi_di_luc=COALESCE($2::timestamptz,clock_timestamp()) WHERE ma_id=ANY($1::uuid[])',
          [b.ticketIds, b.paperOccurredAt ?? null],
        );
        return { departed: b.ticketIds };
      }
      if (op === 'correctTicket') {
        await assertMutable(x, c, visitId);
        const t = await one(
          c,
          'SELECT * FROM buffet.ve_khach WHERE ma_id=$1 AND luot_buffet_id=$2 AND huy_hieu_luc IS NULL FOR UPDATE',
          [p.ticketId, visitId],
        );
        check(t, 'Không thấy vé', 404);
        check(t.age_category !== b.ageCategory, 'Nhóm tuổi không thay đổi');
        await c.query(
          `INSERT INTO buffet.hieu_chinh_so_khach(luot_buffet_id,ve_khach_id,ten_truong_du_lieu,gia_tri_truoc_json,gia_tri_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,'age_category',$3,$4,$5,$6)`,
          [
            visitId,
            t.id,
            JSON.stringify(t.age_category),
            JSON.stringify(b.ageCategory),
            b.reason,
            a.id,
          ],
        );
        await c.query(
          'UPDATE buffet.ve_khach SET nhom_tuoi=$2,tien_ve_ban_dau_vnd=$3 WHERE ma_id=$1',
          [t.id, b.ageCategory, policyRate(v, 'package', t.initial_package_minutes, b.ageCategory)],
        );
        const charges = (
          await c.query(
            `SELECT tc.*,ch.so_phut_them FROM buffet.phi_thoi_gian_ve tc JOIN buffet.thay_doi_thoi_gian ch ON ch.ma_id=tc.thay_doi_thoi_gian_id WHERE tc.ve_khach_id=$1 FOR UPDATE OF tc`,
            [t.id],
          )
        ).rows;
        for (const ch of charges) {
          const prev = await one(
            c,
            'SELECT * FROM buffet.hieu_chinh_phi_ve WHERE phi_thoi_gian_ve_id=$1 ORDER BY lan_hieu_chinh DESC LIMIT 1',
            [ch.id],
          );
          const next =
            ch.charge_kind === 'extension'
              ? BigInt(policyRate(v, 'extension', ch.added_minutes, b.ageCategory))
              : BigInt(policyRate(v, 'package', 90, b.ageCategory)) -
                BigInt(policyRate(v, 'package', 60, b.ageCategory));
          await c.query(
            `INSERT INTO buffet.hieu_chinh_phi_ve(phi_thoi_gian_ve_id,lan_hieu_chinh,so_tien_truoc_vnd,so_tien_sau_vnd,ly_do,chi_tiet_truoc_json,chi_tiet_sau_json,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
            [
              ch.id,
              (prev?.correction_no ?? 0) + 1,
              prev?.amount_after_vnd ?? ch.amount_vnd,
              String(next),
              b.reason,
              JSON.stringify({ age: t.age_category }),
              JSON.stringify({ age: b.ageCategory }),
              a.id,
            ],
          );
        }
        return { id: t.id, ageCategory: b.ageCategory };
      }
      if (op === 'invalidateTicket') {
        await assertMutable(x, c, visitId);
        const ticket = await one(
          c,
          'SELECT * FROM buffet.ve_khach WHERE ma_id=$1 AND luot_buffet_id=$2 AND huy_hieu_luc IS NULL FOR UPDATE',
          [p.ticketId, visitId],
        );
        check(ticket, 'Không thấy vé hợp lệ', 404);
        check(
          Number(
            (await one(
              c,
              'SELECT count(*)::int AS n FROM buffet.ve_khach WHERE luot_buffet_id=$1 AND huy_hieu_luc IS NULL',
              [visitId],
            ))!.n,
          ) > 1,
          'Không vô hiệu vé cuối cùng qua API này',
        );
        await c.query(
          'UPDATE buffet.ve_khach SET huy_hieu_luc=clock_timestamp(),nguoi_huy_hieu_id=$2,ly_do_huy_hieu=$3 WHERE ma_id=$1',
          [ticket.id, a.id, b.reason],
        );
        await c.query(
          "INSERT INTO buffet.hieu_chinh_so_khach(luot_buffet_id,ve_khach_id,ten_truong_du_lieu,gia_tri_truoc_json,gia_tri_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,'ticket_count','1','0',$3,$4)",
          [visitId, ticket.id, b.reason, a.id],
        );
        return { id: ticket.id, invalidated: true };
      }
      if (op === 'handlePaymentRequest') {
        const row = await one(
          c,
          "UPDATE buffet.yeu_cau_thanh_toan SET trang_thai='handled',xu_ly_luc=clock_timestamp(),nguoi_xu_ly_id=$3 WHERE ma_id=$1 AND luot_buffet_id=$2 AND trang_thai='open' RETURNING *",
          [p.requestId, visitId, a.id],
        );
        check(row, 'Yêu cầu không còn mở', 404);
        return row;
      }
      if (op === 'extend' || op === 'upgrade') {
        await assertMutable(x, c, visitId);
        const before = new Date(v.order_deadline),
          actionTime = b.paperOccurredAt ? new Date(b.paperOccurredAt).getTime() : Date.now();
        let minutes = b.minutes,
          after: Date,
          pkg = v.current_package_minutes;
        if (op === 'upgrade') {
          check(pkg === 60 && +before > actionTime, 'Chỉ nâng 60→90 trước hết giờ');
          check(
            !(await one(
              c,
              'SELECT ma_id FROM buffet.thay_doi_thoi_gian WHERE luot_buffet_id=$1 LIMIT 1',
              [visitId],
            )),
            'Không nâng sau gia hạn',
          );
          minutes = 30;
          pkg = 90;
          after = new Date(+before + 30 * 60000);
        } else after = new Date(Math.max(+before, actionTime) + minutes * 60000);
        let tickets = (
          await c.query(
            'SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1 AND roi_di_luc IS NULL AND huy_hieu_luc IS NULL FOR UPDATE',
            [visitId],
          )
        ).rows;
        if (b.continuingTicketIds) {
          check(
            new Set(b.continuingTicketIds).size === b.continuingTicketIds.length &&
              b.continuingTicketIds.every((id: string) => tickets.some((t) => t.id === id)),
            'Vé tiếp tục không hợp lệ',
          );
          tickets = tickets.filter((t) => b.continuingTicketIds.includes(t.id));
        }
        check(tickets.length, 'Không còn khách tiếp tục dùng');
        const ch = (await one(
          c,
          `INSERT INTO buffet.thay_doi_thoi_gian(luot_buffet_id,loai_thay_doi,so_phut_them,goi_truoc,goi_sau,han_truoc,han_sau,xac_nhan_luc,nhan_vien_id,ly_do) VALUES($1,$2,$3,$4,$5,$6,$7,COALESCE($10::timestamptz,clock_timestamp()),$8,$9) RETURNING *`,
          [
            visitId,
            op === 'upgrade' ? 'upgrade' : 'extension',
            minutes,
            v.current_package_minutes,
            pkg,
            before,
            after,
            a.id,
            b.reason ?? null,
            b.paperOccurredAt ?? null,
          ],
        ))!;
        for (const t of tickets) {
          const amount =
            op === 'upgrade'
              ? BigInt(policyRate(v, 'package', 90, t.age_category)) -
                BigInt(policyRate(v, 'package', 60, t.age_category))
              : BigInt(policyRate(v, 'extension', minutes, t.age_category));
          check(amount >= 0n, 'Giá nâng gói không hợp lệ');
          await c.query(
            'INSERT INTO buffet.phi_thoi_gian_ve(luot_buffet_id,thay_doi_thoi_gian_id,ve_khach_id,loai_phi,so_tien_vnd) VALUES($1,$2,$3,$4,$5)',
            [visitId, ch.id, t.id, ch.change_kind, String(amount)],
          );
        }
        await c.query(
          'UPDATE buffet.luot_buffet SET so_phut_goi_hien_tai=$2,han_goi_mon=$3 WHERE ma_id=$1',
          [visitId, pkg, after],
        );
        return ch;
      }
      if (op === 'revokeDevice') {
        await c.query(
          'UPDATE buffet.phien_thiet_bi SET thu_hoi_luc=clock_timestamp(),nguoi_thu_hoi_id=$2,ly_do_thu_hoi=$3 WHERE ma_id=$1 AND thu_hoi_luc IS NULL',
          [p.deviceId, a.id, b.reason],
        );
        return { revoked: true };
      }
      if (op === 'createOrder') {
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
      }
      if (op === 'cancelOrder') {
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
      }
      if (op === 'approve') {
        const order = await one(c, 'SELECT * FROM buffet.don_goi_mon WHERE ma_id=$1 FOR UPDATE', [
          p.orderId,
        ]);
        check(order?.status === 'pending', 'Đơn không còn chờ duyệt');
        const items = (
          await c.query(
            'SELECT * FROM buffet.chi_tiet_don_mon WHERE don_goi_mon_id=$1 FOR UPDATE',
            [p.orderId],
          )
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
      }
      if (op === 'serve' || op === 'exclude' || op === 'correctServing') {
        await assertMutable(x, c, visitId);
        let delivery: any;
        if (op === 'correctServing')
          delivery = await one(c, 'SELECT * FROM buffet.lan_giao_mon WHERE ma_id=$1 FOR UPDATE', [
            p.deliveryId,
          ]);
        const item = await one(
          c,
          'SELECT * FROM buffet.chi_tiet_don_mon WHERE ma_id=$1 FOR UPDATE',
          [delivery?.order_item_id ?? p.itemId],
        );
        check(item, 'Không thấy dòng món', 404);
        const order = await one(c, 'SELECT * FROM buffet.don_goi_mon WHERE ma_id=$1 FOR UPDATE', [
          item.order_id,
        ]);
        check(order && ['approved', 'completed'].includes(order.status), 'Đơn chưa duyệt');
        const progress = (await itemProgress(c, order.id)).find((i) => i.id === item.id)!;
        if (op === 'correctServing') {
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
        } else {
          check(
            progress.served + progress.excluded_after + b.quantity <= item.approved_quantity,
            'Vượt lượng còn phải giao',
          );
          if (op === 'serve')
            await c.query(
              'INSERT INTO buffet.lan_giao_mon(chi_tiet_don_mon_id,so_luong,giao_luc,nhan_vien_id) VALUES($1,$2,COALESCE($4::timestamptz,clock_timestamp()),$3)',
              [item.id, b.quantity, a.id, b.servedAt ?? b.paperOccurredAt ?? null],
            );
          else
            await c.query(
              "INSERT INTO buffet.phan_mon_bi_loai(chi_tiet_don_mon_id,giai_doan_duyet,so_luong,ly_do,nguoi_ghi_nhan_id) VALUES($1,'after_approval',$2,$3,$4)",
              [item.id, b.quantity, b.reason, a.id],
            );
        }
        if (op === 'exclude' && b.markDishUnavailable)
          await c.query(
            'INSERT INTO buffet.hang_doi_cap_nhat_mon(mon_an_id,con_mon,nhan_vien_id) VALUES($1,false,$2)',
            [item.dish_id, a.id],
          );
        await finishOrder(c, order.id);
        return { orderId: order.id, items: await itemProgress(c, order.id) };
      }
      if (op === 'requestPayment')
        return (
          (await paymentRequested(c, visitId)) ??
          one(
            c,
            'INSERT INTO buffet.yeu_cau_thanh_toan(luot_buffet_id,phien_thiet_bi_yeu_cau_id) VALUES($1,$2) RETURNING *',
            [visitId, a.id],
          )
        );
      if (op === 'closeVisit') {
        check((await unsettled(c, visitId)) === 0, 'Còn đơn chưa xử lý');
        const inv = await one(
          db.finance,
          "SELECT ma_id FROM buffet.hoa_don WHERE luot_buffet_id=$1 AND trang_thai='paid'",
          [visitId],
        );
        check(inv, 'Chưa xác nhận thu đủ tiền');
        await c.query(
          'UPDATE buffet.ve_khach SET roi_di_luc=COALESCE(roi_di_luc,clock_timestamp()) WHERE luot_buffet_id=$1 AND huy_hieu_luc IS NULL',
          [visitId],
        );
        await c.query(
          'UPDATE buffet.phien_thiet_bi SET thu_hoi_luc=clock_timestamp(),nguoi_thu_hoi_id=$2,ly_do_thu_hoi=$3 WHERE luot_buffet_id=$1 AND thu_hoi_luc IS NULL',
          [visitId, a.id, b.reason ?? 'Visit closed'],
        );
        return one(
          c,
          "UPDATE buffet.luot_buffet SET trang_thai='closed',dong_luc=COALESCE($3::timestamptz,clock_timestamp()),nguoi_dong_id=$2 WHERE ma_id=$1 RETURNING *",
          [visitId, a.id, b.paperOccurredAt ?? null],
        );
      }
      throw new Error(`Unknown operations action ${op}`);
    }),
  );
  if (op === 'closeVisit' && visitId) clearVisitChat(visitId);
  return result;
}
