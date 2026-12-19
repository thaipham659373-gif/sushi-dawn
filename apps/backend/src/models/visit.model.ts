// =============================================================================
// MODEL · Lượt buffet: mở, xem, nâng gói / gia hạn, đóng.
// Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View.
// =============================================================================
import { check } from '../utils/errors.js';
import { timeBody } from '../validators/ui.js';
import { one } from './db.js';
import type { Context, UIContext } from './shared/context.js';
import {
  assertMutable,
  lockOwnVisit,
  lockVisit,
  ownVisit,
  page,
  receipt,
  resolveVisitId,
} from './shared/context.js';

import { clearVisitChat } from './chat.model.js';
import { unsettled } from './order.model.js';
import { policyRate } from './policy.model.js';
import { runOperation } from './shared/run.js';
import { addTickets } from './ticket.model.js';

/** Danh sách lượt (API cũ). (thao tác 'visits') */
export async function list(x: Context): Promise<any> {
  const { db } = x,
    o = db.operations;
  ownVisit(x);
  const page = [x.query.limit, x.query.offset];
  return (
    await o.query('SELECT * FROM buffet.luot_buffet ORDER BY mo_luc DESC LIMIT $1 OFFSET $2', page)
  ).rows;
}

/** Đọc một lượt. (thao tác 'visit') */
export async function find(x: Context): Promise<any> {
  const { db, params: p } = x,
    o = db.operations;
  ownVisit(x);
  const v = await one(
    o,
    'SELECT ma_id,ban_an_id,trang_thai,so_phut_goi_hien_tai,mo_luc,han_goi_mon,dong_luc FROM buffet.luot_buffet WHERE ma_id=$1',
    [p.visitId],
  );
  check(v, 'Không thấy lượt', 404);
  return v;
}

/** Lịch sử sửa khách/thời gian của lượt. (thao tác 'history') */
export async function history(x: Context): Promise<any> {
  const { db, params: p } = x,
    o = db.operations;
  ownVisit(x);
  const page = [x.query.limit, x.query.offset];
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
}

/** Mở lượt buffet: chụp chính sách giá, tạo vé. (thao tác 'openVisit') */
export async function open(x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'openVisit', async () => {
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
    }),
  );
  return result;
}

/** Gia hạn 30/60 phút, tính phí từng vé. (thao tác 'extend') */
export async function extend(x: Context): Promise<any> {
  const { db, body: b, actor: a } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'extend', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      const v = await lockOwnVisit(c, x, visitId);
      await assertMutable(x, c, visitId);
      const before = new Date(v.order_deadline),
        actionTime = b.paperOccurredAt ? new Date(b.paperOccurredAt).getTime() : Date.now();
      let minutes = b.minutes,
        after: Date,
        pkg = v.current_package_minutes;
      after = new Date(Math.max(+before, actionTime) + minutes * 60000);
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
          'extension',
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
        const amount = BigInt(policyRate(v, 'extension', minutes, t.age_category));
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
    }),
  );
  return result;
}

/** Nâng gói 60 -> 90 phút. (thao tác 'upgrade') */
export async function upgrade(x: Context): Promise<any> {
  const { db, body: b, actor: a } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'upgrade', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      const v = await lockOwnVisit(c, x, visitId);
      await assertMutable(x, c, visitId);
      const before = new Date(v.order_deadline),
        actionTime = b.paperOccurredAt ? new Date(b.paperOccurredAt).getTime() : Date.now();
      let minutes = b.minutes,
        after: Date,
        pkg = v.current_package_minutes;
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
          'upgrade',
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
          BigInt(policyRate(v, 'package', 90, t.age_category)) -
          BigInt(policyRate(v, 'package', 60, t.age_category));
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
    }),
  );
  return result;
}

/** Đóng lượt khi đã thu đủ tiền. (thao tác 'closeVisit') */
export async function close(x: Context): Promise<any> {
  const { db, body: b, actor: a } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'closeVisit', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      const v = await lockVisit(c, visitId, false);
      if (v.status === 'closed') return v;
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
    }),
  );
  if (visitId) clearVisitChat(visitId);
  return result;
}

/** NV03 · Nhân viên mở lượt. */
export async function openFromStaff(x: UIContext): Promise<any> {
  const { params: p, actor: a } = x;
  return runOperation(x, 'openVisit');
}

/** NV04 · Chi tiết lượt: vé, thời gian, phí. */
export async function detailForStaff(x: UIContext): Promise<any> {
  const { db, params: p, actor: a } = x,
    o = db.operations;
  const visitId = p.visitId ?? a.visitId;
  const v = await one(o, 'SELECT * FROM buffet.luot_buffet WHERE ma_id=$1', [visitId]);
  check(v, 'Không thấy lượt', 404);
  return {
    visit: v,
    tickets: (
      await o.query('SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1 ORDER BY so_ve', [
        visitId,
      ])
    ).rows,
    timeChanges: (
      await o.query(
        'SELECT * FROM buffet.thay_doi_thoi_gian WHERE luot_buffet_id=$1 ORDER BY xac_nhan_luc',
        [visitId],
      )
    ).rows,
    charges: (
      await o.query(
        'SELECT ch.*,COALESCE((SELECT so_tien_sau_vnd FROM buffet.hieu_chinh_phi_ve e WHERE e.phi_thoi_gian_ve_id=ch.ma_id ORDER BY lan_hieu_chinh DESC LIMIT 1),ch.so_tien_vnd) AS effective_amount_vnd FROM buffet.phi_thoi_gian_ve ch WHERE luot_buffet_id=$1 ORDER BY tao_luc',
        [visitId],
      )
    ).rows,
    pendingOrders: await unsettled(o, visitId!),
  };
}

/** QL09 · Lịch sử một lượt (quản lý). */
export async function detailForManager(x: UIContext): Promise<any> {
  const { db, params: p, actor: a } = x,
    o = db.operations;
  const visitId = p.visitId ?? a.visitId;
  const v = await one(o, 'SELECT * FROM buffet.luot_buffet WHERE ma_id=$1', [visitId]);
  check(v, 'Không thấy lượt', 404);
  const managerOrders = page(x, await runOperation(x, 'orders', {}, { visitId }));
  return {
    visit: v,
    tickets: (
      await o.query('SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1 ORDER BY so_ve', [
        visitId,
      ])
    ).rows,
    timeChanges: (
      await o.query(
        'SELECT * FROM buffet.thay_doi_thoi_gian WHERE luot_buffet_id=$1 ORDER BY xac_nhan_luc',
        [visitId],
      )
    ).rows,
    charges: (
      await o.query(
        'SELECT ch.*,COALESCE((SELECT so_tien_sau_vnd FROM buffet.hieu_chinh_phi_ve e WHERE e.phi_thoi_gian_ve_id=ch.ma_id ORDER BY lan_hieu_chinh DESC LIMIT 1),ch.so_tien_vnd) AS effective_amount_vnd FROM buffet.phi_thoi_gian_ve ch WHERE luot_buffet_id=$1 ORDER BY tao_luc',
        [visitId],
      )
    ).rows,
    ...(managerOrders
      ? { orders: managerOrders.items, nextOrdersCursor: managerOrders.nextCursor }
      : {}),
    pendingOrders: await unsettled(o, visitId!),
  };
}

/** NV08 · Xem trước phí nâng gói / gia hạn. */
export async function quoteTimeChange(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    o = db.operations;
  const data = timeBody.parse(b);
  const quote = await o.transaction(async (c) => {
    const v = await assertMutable(x, c, p.visitId!);
    const tickets = (
      await c.query(
        'SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1 AND roi_di_luc IS NULL AND huy_hieu_luc IS NULL ORDER BY so_ve',
        [p.visitId],
      )
    ).rows;
    check(
      new Set(data.continuingTicketIds).size === data.continuingTicketIds.length &&
        data.continuingTicketIds.every((id) => tickets.some((t) => t.id === id)),
      'Vé tiếp tục không hợp lệ',
    );
    const kind = data.kind;
    check(kind, 'Thiếu kind', 400);
    if (kind === 'upgrade') {
      check(
        v.current_package_minutes === 60 && new Date(v.order_deadline).getTime() > Date.now(),
        'Không thể nâng gói',
      );
      check(
        !(await one(
          c,
          'SELECT ma_id FROM buffet.thay_doi_thoi_gian WHERE luot_buffet_id=$1 LIMIT 1',
          [p.visitId],
        )),
        'Đã có gia hạn',
      );
    } else check(data.extensionMinutes, 'Thiếu extensionMinutes', 400);
    const selected = tickets.filter((t) => data.continuingTicketIds.includes(t.id));
    const charges = selected.map((t) => ({
      ticketId: t.id,
      amountVnd:
        kind === 'upgrade'
          ? String(
              BigInt(policyRate(v, 'package', 90, t.age_category)) -
                BigInt(policyRate(v, 'package', 60, t.age_category)),
            )
          : policyRate(v, 'extension', data.extensionMinutes!, t.age_category),
    }));
    return {
      kind,
      charges,
      totalVnd: charges.reduce((s, t) => s + BigInt(t.amountVnd), 0n).toString(),
    };
  });
  return quote;
}

/** NV09 · Nâng gói 60 -> 90. */
export async function upgradeFromStaff(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    o = db.operations;
  const data = timeBody.parse(b);
  // Tính thử như NV08 trước (kiểm tra vé / gói hợp lệ), rồi mới ghi thật.
  await o.transaction(async (c) => {
    const v = await assertMutable(x, c, p.visitId!);
    const tickets = (
      await c.query(
        'SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1 AND roi_di_luc IS NULL AND huy_hieu_luc IS NULL ORDER BY so_ve',
        [p.visitId],
      )
    ).rows;
    check(
      new Set(data.continuingTicketIds).size === data.continuingTicketIds.length &&
        data.continuingTicketIds.every((id) => tickets.some((t) => t.id === id)),
      'Vé tiếp tục không hợp lệ',
    );
    const kind: string = 'upgrade';
    check(kind, 'Thiếu kind', 400);
    if (kind === 'upgrade') {
      check(
        v.current_package_minutes === 60 && new Date(v.order_deadline).getTime() > Date.now(),
        'Không thể nâng gói',
      );
      check(
        !(await one(
          c,
          'SELECT ma_id FROM buffet.thay_doi_thoi_gian WHERE luot_buffet_id=$1 LIMIT 1',
          [p.visitId],
        )),
        'Đã có gia hạn',
      );
    } else check(data.extensionMinutes, 'Thiếu extensionMinutes', 400);
    const selected = tickets.filter((t) => data.continuingTicketIds.includes(t.id));
    const charges = selected.map((t) => ({
      ticketId: t.id,
      amountVnd:
        kind === 'upgrade'
          ? String(
              BigInt(policyRate(v, 'package', 90, t.age_category)) -
                BigInt(policyRate(v, 'package', 60, t.age_category)),
            )
          : policyRate(v, 'extension', data.extensionMinutes!, t.age_category),
    }));
    return {
      kind,
      charges,
      totalVnd: charges.reduce((s, t) => s + BigInt(t.amountVnd), 0n).toString(),
    };
  });
  return runOperation(x, 'upgrade', {
    minutes: data.extensionMinutes,
    reason: data.reason,
    continuingTicketIds: data.continuingTicketIds,
  });
}

/** NV10 · Gia hạn 30 / 60 phút. */
export async function extendFromStaff(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    o = db.operations;
  const data = timeBody.parse(b);
  // Tính thử như NV08 trước (kiểm tra vé / gói hợp lệ), rồi mới ghi thật.
  await o.transaction(async (c) => {
    const v = await assertMutable(x, c, p.visitId!);
    const tickets = (
      await c.query(
        'SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1 AND roi_di_luc IS NULL AND huy_hieu_luc IS NULL ORDER BY so_ve',
        [p.visitId],
      )
    ).rows;
    check(
      new Set(data.continuingTicketIds).size === data.continuingTicketIds.length &&
        data.continuingTicketIds.every((id) => tickets.some((t) => t.id === id)),
      'Vé tiếp tục không hợp lệ',
    );
    const kind: string = 'extension';
    check(kind, 'Thiếu kind', 400);
    if (kind === 'upgrade') {
      check(
        v.current_package_minutes === 60 && new Date(v.order_deadline).getTime() > Date.now(),
        'Không thể nâng gói',
      );
      check(
        !(await one(
          c,
          'SELECT ma_id FROM buffet.thay_doi_thoi_gian WHERE luot_buffet_id=$1 LIMIT 1',
          [p.visitId],
        )),
        'Đã có gia hạn',
      );
    } else check(data.extensionMinutes, 'Thiếu extensionMinutes', 400);
    const selected = tickets.filter((t) => data.continuingTicketIds.includes(t.id));
    const charges = selected.map((t) => ({
      ticketId: t.id,
      amountVnd:
        kind === 'upgrade'
          ? String(
              BigInt(policyRate(v, 'package', 90, t.age_category)) -
                BigInt(policyRate(v, 'package', 60, t.age_category)),
            )
          : policyRate(v, 'extension', data.extensionMinutes!, t.age_category),
    }));
    return {
      kind,
      charges,
      totalVnd: charges.reduce((s, t) => s + BigInt(t.amountVnd), 0n).toString(),
    };
  });
  return runOperation(x, 'extend', {
    minutes: data.extensionMinutes,
    reason: data.reason,
    continuingTicketIds: data.continuingTicketIds,
  });
}

/** NV12 · Đóng lượt khi khách đã rời. */
export async function closeFromStaff(x: UIContext): Promise<any> {
  const { body: b } = x;
  return runOperation(x, 'closeVisit', { guestsLeft: b.guestsHaveLeft ?? b.guestsLeft });
}
