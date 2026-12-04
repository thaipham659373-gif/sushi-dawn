import { lastVisitMessage } from './visit-chat.js';
import { tableKey, verifyTable, customerInformation, parseCustomer } from './customer.js';
import { schemas } from '../validators/schemas.js';
import { z } from 'zod';
import type { UIContext } from './ui-common.js';
import { page, pagination, match, etag } from './ui-common.js';
import { obj, uid, text, count, reason, timeBody } from '../validators/ui.js';
import { one } from '../repositories/database.js';
import { operations, itemProgress, policyRate, unsettled } from './operations.js';
import { receipt, lockVisit, assertMutable, paymentRequested } from './context.js';
import { check } from '../utils/errors.js';
export async function uiOperations(id: string, x: UIContext): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations,
    pg = pagination(x);
  const run = (op: string, body: any = b, params: any = p) => {
    const validators: Record<string, z.ZodTypeAny> = {
      openVisit: schemas.open,
      addGuests: schemas.guests,
      depart: schemas.depart,
      closeVisit: schemas.close,
      revokeDevice: schemas.reason,
      createOrder: schemas.order,
      cancelOrder: schemas.reason,
      approve: schemas.approve.extend({ soldOutDishIds: z.array(uid).optional() }),
      serve: schemas.quantity.extend({
        servedAt: z.string().datetime({ offset: true }).optional(),
      }),
      exclude: schemas.exclude.extend({ markDishUnavailable: z.boolean().optional() }),
      correctServing: schemas.servingCorrection.extend({
        expectedQuantityBefore: z.number().int().min(0).optional(),
      }),
    };
    return operations(op, {
      ...x,
      body: validators[op] ? validators[op]!.parse(body) : body,
      params,
      query: { ...x.query, limit: pg.limit + 1, offset: pg.offset },
    });
  };
  const visitId = p.visitId ?? a.visitId;
  if (id === 'CC02') {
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
  if (id === 'QL32') {
    const result = await o.query(
      "SELECT t.ma_id,t.ma,t.ten_ban AS name,t.dang_hoat_dong,EXISTS(SELECT 1 FROM buffet.luot_buffet v WHERE v.ban_an_id=t.ma_id AND v.trang_thai='open') AS has_open_visit FROM buffet.ban_an t ORDER BY t.ma,t.ma_id LIMIT $1 OFFSET $2",
      [pg.limit + 1, pg.offset],
    );
    return page(x, result.rows);
  }
  if (id === 'QL31') {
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
  if (id === 'KH02') {
    const visit = await run('visit', {}, { visitId: a.visitId });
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
  if (id === 'NV01') {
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
  if (id === 'NV02') {
    const t = await one(o, 'SELECT * FROM buffet.ban_an WHERE ma_id=$1', [p.tableId]);
    check(t, 'Không thấy bàn', 404);
    const v = await one(
      o,
      "SELECT ma_id FROM buffet.luot_buffet WHERE ban_an_id=$1 AND trang_thai='open'",
      [p.tableId],
    );
    return {
      table: t,
      visit: v ? await run('visit', {}, { visitId: v.id }) : null,
    };
  }
  if (id === 'NV03') return run('openVisit');
  if (id === 'NV04' || id === 'QL09') {
    const v = await one(o, 'SELECT * FROM buffet.luot_buffet WHERE ma_id=$1', [visitId]);
    check(v, 'Không thấy lượt', 404);
    const managerOrders = id === 'QL09' ? page(x, await run('orders', {}, { visitId })) : null;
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
  if (id === 'NV05') return run('addGuests');
  if (id === 'NV06' && b.ticketIds) return run('depart');
  if (id === 'NV06') {
    const data = obj({ adultCount: count, childCount: count, reason: text.optional() }).parse(b);
    return o.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
        await lockVisit(c, p.visitId!);
        const ids = [];
        for (const age of ['adult', 'child']) {
          const n = data[age === 'adult' ? 'adultCount' : 'childCount'];
          const rows = (
            await c.query(
              'SELECT ma_id FROM buffet.ve_khach WHERE luot_buffet_id=$1 AND nhom_tuoi=$2 AND roi_di_luc IS NULL AND huy_hieu_luc IS NULL ORDER BY so_ve FOR UPDATE',
              [p.visitId, age],
            )
          ).rows;
          check(rows.length >= n, 'Số người rời vượt số còn dùng');
          ids.push(...rows.slice(0, n).map((t) => t.id));
        }
        check(ids.length, 'Phải có người rời', 400);
        await c.query(
          'UPDATE buffet.ve_khach SET roi_di_luc=clock_timestamp() WHERE ma_id=ANY($1::uuid[])',
          [ids],
        );
        return { departed: ids };
      }),
    );
  }
  if (id === 'NV07') {
    const data = obj({
      corrections: z
        .array(
          obj({
            ticketId: uid,
            fieldName: z.enum(['age_category', 'joined_at', 'departed_at']),
            expectedBefore: z.any(),
            correctedValue: z.any(),
          }),
        )
        .min(1),
      reason: text,
    }).parse(b);
    return o.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
        await assertMutable(x, c, p.visitId!);
        for (const corr of data.corrections) {
          const t = await one(
            c,
            'SELECT * FROM buffet.ve_khach WHERE ma_id=$1 AND luot_buffet_id=$2 FOR UPDATE',
            [corr.ticketId, p.visitId],
          );
          check(t, 'Không thấy vé', 404);
          check(
            JSON.stringify(
              t[corr.fieldName] instanceof Date
                ? t[corr.fieldName].toISOString()
                : t[corr.fieldName],
            ) === JSON.stringify(corr.expectedBefore),
            'Giá trị trước đã đổi',
          );
          if (corr.fieldName === 'age_category') {
            const age = z.enum(['adult', 'child']).parse(corr.correctedValue);
            check(age !== t.age_category, 'Nhóm tuổi không thay đổi');
            const visit = await lockVisit(c, p.visitId!);
            await c.query(
              'INSERT INTO buffet.hieu_chinh_so_khach(luot_buffet_id,ve_khach_id,ten_truong_du_lieu,gia_tri_truoc_json,gia_tri_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7)',
              [
                p.visitId,
                t.id,
                corr.fieldName,
                JSON.stringify(t.age_category),
                JSON.stringify(age),
                data.reason,
                a.id,
              ],
            );
            await c.query(
              'UPDATE buffet.ve_khach SET nhom_tuoi=$2,tien_ve_ban_dau_vnd=$3 WHERE ma_id=$1',
              [t.id, age, policyRate(visit, 'package', t.initial_package_minutes, age)],
            );
            const charges = (
              await c.query(
                'SELECT ch.*,tc.so_phut_them FROM buffet.phi_thoi_gian_ve ch JOIN buffet.thay_doi_thoi_gian tc ON tc.ma_id=ch.thay_doi_thoi_gian_id WHERE ch.ve_khach_id=$1 FOR UPDATE OF ch',
                [t.id],
              )
            ).rows;
            for (const ch of charges) {
              const prev = await one(
                c,
                'SELECT * FROM buffet.hieu_chinh_phi_ve WHERE phi_thoi_gian_ve_id=$1 ORDER BY lan_hieu_chinh DESC LIMIT 1',
                [ch.id],
              );
              const value =
                ch.charge_kind === 'upgrade'
                  ? String(
                      BigInt(policyRate(visit, 'package', 90, age)) -
                        BigInt(policyRate(visit, 'package', 60, age)),
                    )
                  : policyRate(visit, 'extension', ch.added_minutes, age);
              await c.query(
                'INSERT INTO buffet.hieu_chinh_phi_ve(phi_thoi_gian_ve_id,lan_hieu_chinh,so_tien_truoc_vnd,so_tien_sau_vnd,chi_tiet_truoc_json,chi_tiet_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
                [
                  ch.id,
                  (prev?.correction_no ?? 0) + 1,
                  prev?.amount_after_vnd ?? ch.amount_vnd,
                  value,
                  JSON.stringify({ age: t.age_category }),
                  JSON.stringify({ age }),
                  data.reason,
                  a.id,
                ],
              );
            }
            continue;
          }
          const corrected =
            corr.correctedValue === null
              ? null
              : z.string().datetime({ offset: true }).parse(corr.correctedValue);
          if (corr.fieldName === 'joined_at')
            check(
              corrected !== null && new Date(corrected) <= new Date(t.departed_at ?? Date.now()),
              'Mốc tham gia không hợp lệ',
            );
          else
            check(
              corrected === null || new Date(corrected) >= new Date(t.joined_at),
              'Mốc rời không hợp lệ',
            );
          const column = corr.fieldName === 'joined_at' ? 'tham_gia_luc' : 'roi_di_luc';
          await c.query(`UPDATE buffet.ve_khach SET ${column}=$2 WHERE ma_id=$1`, [
            t.id,
            corrected,
          ]);
          await c.query(
            'INSERT INTO buffet.hieu_chinh_so_khach(luot_buffet_id,ve_khach_id,ten_truong_du_lieu,gia_tri_truoc_json,gia_tri_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7)',
            [
              p.visitId,
              t.id,
              corr.fieldName,
              JSON.stringify(corr.expectedBefore),
              JSON.stringify(corrected),
              data.reason,
              a.id,
            ],
          );
        }
        return { corrected: data.corrections.length };
      }),
    );
  }
  if (['NV08', 'NV09', 'NV10'].includes(id)) {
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
      const kind = id === 'NV09' ? 'upgrade' : id === 'NV10' ? 'extension' : data.kind;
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
    if (id === 'NV08') return quote;
    return run(id === 'NV09' ? 'upgrade' : 'extend', {
      minutes: data.extensionMinutes,
      reason: data.reason,
      continuingTicketIds: data.continuingTicketIds,
    });
  }
  if (id === 'NV11') {
    const data = obj({
      correctedAmountVnd: z.string().regex(/^\d{1,15}$/),
      detailAfter: z.record(z.unknown()).default({}),
      reason: text,
    }).parse(b);
    return o.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
        const found = await one(c, 'SELECT * FROM buffet.phi_thoi_gian_ve WHERE ma_id=$1', [
          p.chargeId,
        ]);
        check(found, 'Không thấy phí', 404);
        const v = await assertMutable(x, c, found.visit_id);
        const charge = await one(
          c,
          'SELECT * FROM buffet.phi_thoi_gian_ve WHERE ma_id=$1 FOR UPDATE',
          [p.chargeId],
        );
        const t = await one(c, 'SELECT * FROM buffet.ve_khach WHERE ma_id=$1', [charge!.ticket_id]);
        const change = await one(c, 'SELECT * FROM buffet.thay_doi_thoi_gian WHERE ma_id=$1', [
          charge!.time_change_id,
        ]);
        const expected =
          charge!.charge_kind === 'upgrade'
            ? String(
                BigInt(policyRate(v, 'package', 90, t!.age_category)) -
                  BigInt(policyRate(v, 'package', 60, t!.age_category)),
              )
            : policyRate(v, 'extension', change!.added_minutes, t!.age_category);
        check(data.correctedAmountVnd === expected, 'Phí sửa phải đúng snapshot chính sách');
        const prev = await one(
          c,
          'SELECT * FROM buffet.hieu_chinh_phi_ve WHERE phi_thoi_gian_ve_id=$1 ORDER BY lan_hieu_chinh DESC LIMIT 1',
          [p.chargeId],
        );
        return one(
          c,
          'INSERT INTO buffet.hieu_chinh_phi_ve(phi_thoi_gian_ve_id,lan_hieu_chinh,so_tien_truoc_vnd,so_tien_sau_vnd,chi_tiet_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',
          [
            p.chargeId,
            (prev?.correction_no ?? 0) + 1,
            prev?.amount_after_vnd ?? charge!.amount_vnd,
            data.correctedAmountVnd,
            JSON.stringify(data.detailAfter),
            data.reason,
            a.id,
          ],
        );
      }),
    );
  }
  if (id === 'NV12') return run('closeVisit', { guestsLeft: b.guestsHaveLeft ?? b.guestsLeft });
  if (id === 'NV13') {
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
  if (id === 'NV49') {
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
  if (id === 'NV16') return run('revokeDevice', reason.parse(b), { deviceId: p.sessionId });
  if (id === 'NV17' || id === 'KH04') {
    const status = x.query.status ?? null;
    check(
      !status || ['pending', 'approved', 'completed', 'rejected', 'cancelled'].includes(status),
      'status không hợp lệ',
      400,
    );
    const rows = (
      await o.query(
        `SELECT m.*,d.ten_khach ${id === 'NV17' ? ', d.ma_id AS device_session_id,d.so_dien_thoai' : ''} FROM buffet.don_goi_mon m LEFT JOIN buffet.phien_thiet_bi d ON d.ma_id=m.phien_thiet_bi_tao_id WHERE ($1::uuid IS NULL OR m.luot_buffet_id=$1) AND ($2::text IS NULL OR m.trang_thai=$2) AND ($5::uuid IS NULL OR m.phien_thiet_bi_tao_id=$5) ORDER BY m.nhan_don_luc ${x.query.sort === 'receivedAt asc' ? 'ASC' : 'DESC'},m.ma_id LIMIT $3 OFFSET $4`,
        [
          id === 'KH04' ? a.visitId : (x.query.visitId ?? null),
          status,
          pg.limit + 1,
          pg.offset,
          id === 'NV17' ? (x.query.deviceSessionId ?? null) : null,
        ],
      )
    ).rows;
    for (const r of rows) r.items = await itemProgress(o, r.id);
    return page(x, rows);
  }
  if (id === 'NV18' || id === 'KH06') {
    const order = await one(o, 'SELECT * FROM buffet.don_goi_mon WHERE ma_id=$1', [p.orderId]);
    check(order && (id !== 'KH06' || order.visit_id === a.visitId), 'Không thấy đơn', 404);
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
        ...(id === 'NV18'
          ? { deviceSessionId: device?.id ?? null, phoneNumber: device?.phone_number ?? null }
          : {}),
      },
      etag: etag({ order, items }),
      items,
      ...(id === 'NV18'
        ? {
            deliveries: (
              await o.query(
                'SELECT d.ma_id,d.chi_tiet_don_mon_id,d.giao_luc,d.so_luong,COALESCE((SELECT so_phan_sau FROM buffet.hieu_chinh_luong_giao c WHERE c.lan_giao_mon_id=d.ma_id ORDER BY lan_hieu_chinh DESC LIMIT 1),d.so_luong) AS effective_quantity FROM buffet.lan_giao_mon d JOIN buffet.chi_tiet_don_mon i ON i.ma_id=d.chi_tiet_don_mon_id WHERE i.don_goi_mon_id=$1 ORDER BY d.giao_luc',
                [order.id],
              )
            ).rows,
          }
        : {}),
      exclusions: (
        await o.query(
          'SELECT e.* FROM buffet.phan_mon_bi_loai e JOIN buffet.chi_tiet_don_mon i ON i.ma_id=e.chi_tiet_don_mon_id WHERE i.don_goi_mon_id=$1',
          [order.id],
        )
      ).rows,
    };
  }
  if (id === 'KH13') {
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
  if (id === 'KH05') {
    return run(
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
  if (id === 'KH07') return run('cancelOrder', { reason: b.reason ?? 'Khách hủy đơn' });
  if (id === 'NV19') {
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
    return run('approve', {
      items: data.items.map((i) => ({
        itemId: i.orderItemId,
        quantity: i.approvedQuantity,
        reason: i.exclusionReason,
      })),
      soldOutDishIds: data.soldOutDishIds,
    });
  }
  if (id === 'NV20')
    return o.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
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
  if (id === 'NV21') {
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
    return run(
      'exclude',
      {
        quantity: data.quantity,
        reason: data.reason,
        markDishUnavailable: data.markDishUnavailable,
      },
      { itemId: p.orderItemId },
    );
  }
  if (id === 'NV24')
    return run(
      'serve',
      obj({
        quantity: z.number().int().positive(),
        servedAt: z.string().datetime({ offset: true }).optional(),
      }).parse(b),
      { itemId: p.orderItemId },
    );
  if (id === 'NV25')
    return run('correctServing', {
      quantity: b.correctedQuantity ?? b.quantity,
      reason: b.reason,
      expectedQuantityBefore: b.expectedQuantityBefore,
    });
  if (id === 'KH09')
    return one(
      o,
      'SELECT * FROM buffet.yeu_cau_thanh_toan WHERE luot_buffet_id=$1 ORDER BY yeu_cau_luc DESC LIMIT 1',
      [a.visitId],
    );
  if (id === 'KH10')
    return o.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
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
  if (id === 'KH11')
    return one(
      o,
      "SELECT * FROM buffet.yeu_cau_ho_tro WHERE luot_buffet_id=$1 AND trang_thai IN ('pending','accepted') ORDER BY tao_luc DESC LIMIT 1",
      [a.visitId],
    );
  if (id === 'KH12')
    return o.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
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
  if (id === 'NV26' || id === 'NV29') {
    const table = id === 'NV26' ? 'yeu_cau_ho_tro' : 'yeu_cau_thanh_toan',
      order = id === 'NV26' ? 'tao_luc' : 'yeu_cau_luc',
      deviceField = id === 'NV26' ? 'phien_thiet_bi_id' : 'phien_thiet_bi_yeu_cau_id';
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
  if (['NV27', 'NV28', 'NV30'].includes(id))
    return o.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
        const table = id === 'NV30' ? 'yeu_cau_thanh_toan' : 'yeu_cau_ho_tro';
        const r = await one(c, `SELECT * FROM buffet.${table} WHERE ma_id=$1`, [p.requestId]);
        check(r, 'Không thấy yêu cầu', 404);
        await lockVisit(c, r.visit_id ?? r.luot_buffet_id);
        const sql =
          id === 'NV30'
            ? "UPDATE buffet.yeu_cau_thanh_toan SET trang_thai='handled',xu_ly_luc=clock_timestamp(),nguoi_xu_ly_id=$2 WHERE ma_id=$1 AND trang_thai='open' RETURNING *"
            : id === 'NV27'
              ? "UPDATE buffet.yeu_cau_ho_tro SET trang_thai='accepted',tiep_nhan_luc=clock_timestamp(),nguoi_tiep_nhan_id=$2 WHERE ma_id=$1 AND trang_thai='pending' RETURNING *"
              : "UPDATE buffet.yeu_cau_ho_tro SET trang_thai='completed',hoan_tat_luc=clock_timestamp(),nguoi_hoan_tat_id=$2,ghi_chu=$3 WHERE ma_id=$1 AND trang_thai='accepted' RETURNING *";
        const row = await one(
          c,
          sql,
          id === 'NV28' ? [p.requestId, a.id, b.note ?? null] : [p.requestId, a.id],
        );
        check(row, 'Yêu cầu đã đổi trạng thái');
        return row;
      }),
    );
  throw new Error('Unhandled operations contract ' + id);
}
