/**
 * GHI CHÚ ĐỌC MÃ — src/services/ui-operations.ts
 * Vai trò: Chuyển các API khách/nhân viên sang nghiệp vụ phục vụ.
 * Luồng: Chọn ID → kiểm tra lượt, quyền và payload → đọc trạng thái hoặc thực hiện lệnh dưới khóa/receipt → trả dữ liệu bàn, đơn, khách hoặc hỗ trợ.
 * Điểm đọc: uiOperations.
 */
import { z } from 'zod';
import type { UIContext } from '../models/context.js';
import * as queries from '../repositories/ui-operations.repository.js';
import { check } from '../utils/errors.js';
import { schemas } from '../validators/schemas.js';
import { count, obj, reason, text, timeBody, uid } from '../validators/ui.js';
import { assertMutable, lockVisit, paymentRequested, receipt } from './context.js';
import { customerInformation, parseCustomer, tableKey, verifyTable } from './customer.js';
import { itemProgress, operations, policyRate, unsettled } from './operations.js';
import { etag, match, page, pagination } from './ui-common.js';
import { lastVisitMessage } from './visit-chat.js';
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
    const t = await queries.findLuotBuffetForCC02(o, [p.tableCode]);
    verifyTable(t, x.query.k);
    return {
      table: { code: t.code, label: t.label },
      entryState: t.is_open ? 'open' : 'not_open',
    };
  }
  if (id === 'QL32') {
    const result = await queries.listLuotBuffetForQL32(o, [pg.limit + 1, pg.offset]);
    return page(x, result.rows);
  }
  if (id === 'QL31') {
    const table = await queries.findBanAnForQL31(o, [p.tableId]);
    check(table, 'Table not found', 404);
    const url = new URL('/ban/' + encodeURIComponent(table.code), process.env.PUBLIC_WEB_URL);
    url.searchParams.set('k', tableKey(table.id));
    return { tableCode: table.code, url: url.href };
  }
  if (id === 'KH02') {
    const visit = await run('visit', {}, { visitId: a.visitId });
    const bill = await queries.findHoaDonForKH02(db.finance, [a.visitId]);
    const requestedPayment = !!(await paymentRequested(o, a.visitId!));
    return {
      requestedPayment,
      chatLastMessageAt: lastVisitMessage(a.visitId)?.sentAt ?? null,
      table: await queries.findBanAnForKH02(o, [visit.dining_table_id]),
      device: await queries.findPhienThietBiForKH02(o, [a.id]),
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
      await queries.listDonGoiMonForNV01(o, [
        x.query.q ? '%' + x.query.q + '%' : null,
        pg.limit + 1,
        pg.offset,
      ])
    ).rows;
    for (const row of rows) {
      const bill = row.visit_id
        ? await queries.findHoaDonForKH02(db.finance, [row.visit_id])
        : null;
      row.hasNewGuestMessage = lastVisitMessage(row.visit_id)?.senderRole === 'guest';
      row.chatLastMessageAt = lastVisitMessage(row.visit_id)?.sentAt ?? null;
      row.remaining_portions = 0;
      if (row.visit_id) {
        const orders = (await queries.listDonGoiMonForNV012(o, [row.visit_id])).rows;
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
    const t = await queries.findBanAnForNV02(o, [p.tableId]);
    check(t, 'Không thấy bàn', 404);
    const v = await queries.findLuotBuffetForNV02(o, [p.tableId]);
    return {
      table: t,
      visit: v ? await run('visit', {}, { visitId: v.id }) : null,
    };
  }
  if (id === 'NV03') return run('openVisit');
  if (id === 'NV04' || id === 'QL09') {
    const v = await queries.findLuotBuffetForNV04(o, [visitId]);
    check(v, 'Không thấy lượt', 404);
    const managerOrders = id === 'QL09' ? page(x, await run('orders', {}, { visitId })) : null;
    return {
      visit: v,
      tickets: (await queries.listVeKhachForNV04(o, [visitId])).rows,
      timeChanges: (await queries.listThayDoiThoiGianForNV04(o, [visitId])).rows,
      charges: (await queries.listHieuChinhPhiVeForNV04(o, [visitId])).rows,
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
          const rows = (await queries.listVeKhachForUpdateForNV06(c, [p.visitId, age])).rows;
          check(rows.length >= n, 'Số người rời vượt số còn dùng');
          ids.push(...rows.slice(0, n).map((t) => t.id));
        }
        check(ids.length, 'Phải có người rời', 400);
        await queries.updateVeKhachForNV06(c, [ids]);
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
          const t = await queries.findVeKhachForUpdateForNV07(c, [corr.ticketId, p.visitId]);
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
            await queries.insertHieuChinhSoKhachForNV07(c, [
              p.visitId,
              t.id,
              corr.fieldName,
              JSON.stringify(t.age_category),
              JSON.stringify(age),
              data.reason,
              a.id,
            ]);
            await queries.updateVeKhachForNV07(c, [
              t.id,
              age,
              policyRate(visit, 'package', t.initial_package_minutes, age),
            ]);
            const charges = (await queries.listPhiThoiGianVeForUpdateForNV07(c, [t.id])).rows;
            for (const ch of charges) {
              const prev = await queries.findHieuChinhPhiVeForNV07(c, [ch.id]);
              const value =
                ch.charge_kind === 'upgrade'
                  ? String(
                      BigInt(policyRate(visit, 'package', 90, age)) -
                        BigInt(policyRate(visit, 'package', 60, age)),
                    )
                  : policyRate(visit, 'extension', ch.added_minutes, age);
              await queries.insertHieuChinhPhiVeForNV07(c, [
                ch.id,
                (prev?.correction_no ?? 0) + 1,
                prev?.amount_after_vnd ?? ch.amount_vnd,
                value,
                JSON.stringify({ age: t.age_category }),
                JSON.stringify({ age }),
                data.reason,
                a.id,
              ]);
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
          await queries.updateTicketTime(c, [t.id, corrected], corr.fieldName);
          await queries.insertHieuChinhSoKhachForNV07(c, [
            p.visitId,
            t.id,
            corr.fieldName,
            JSON.stringify(corr.expectedBefore),
            JSON.stringify(corrected),
            data.reason,
            a.id,
          ]);
        }
        return { corrected: data.corrections.length };
      }),
    );
  }
  if (['NV08', 'NV09', 'NV10'].includes(id)) {
    const data = timeBody.parse(b);
    const quote = await o.transaction(async (c) => {
      const v = await assertMutable(x, c, p.visitId!);
      const tickets = (await queries.listVeKhachForUiOperations(c, [p.visitId])).rows;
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
        check(!(await queries.findThayDoiThoiGianForUiOperations(c, [p.visitId])), 'Đã có gia hạn');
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
        const found = await queries.findPhiThoiGianVeForNV11(c, [p.chargeId]);
        check(found, 'Không thấy phí', 404);
        const v = await assertMutable(x, c, found.visit_id);
        const charge = await queries.findPhiThoiGianVeForUpdateForNV11(c, [p.chargeId]);
        const t = await queries.findVeKhachForNV11(c, [charge!.ticket_id]);
        const change = await queries.findThayDoiThoiGianForNV11(c, [charge!.time_change_id]);
        const expected =
          charge!.charge_kind === 'upgrade'
            ? String(
                BigInt(policyRate(v, 'package', 90, t!.age_category)) -
                  BigInt(policyRate(v, 'package', 60, t!.age_category)),
              )
            : policyRate(v, 'extension', change!.added_minutes, t!.age_category);
        check(data.correctedAmountVnd === expected, 'Phí sửa phải đúng snapshot chính sách');
        const prev = await queries.findHieuChinhPhiVeForNV07(c, [p.chargeId]);
        return queries.insertHieuChinhPhiVeForNV11(c, [
          p.chargeId,
          (prev?.correction_no ?? 0) + 1,
          prev?.amount_after_vnd ?? charge!.amount_vnd,
          data.correctedAmountVnd,
          JSON.stringify(data.detailAfter),
          data.reason,
          a.id,
        ]);
      }),
    );
  }
  if (id === 'NV12') return run('closeVisit', { guestsLeft: b.guestsHaveLeft ?? b.guestsLeft });
  if (id === 'NV13') {
    const devices = (await queries.listDonGoiMonForNV13(o, [visitId])).rows;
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
        const device = await queries.findPhienThietBiForNV49(c, [p.sessionId]);
        check(device, 'Device session not found', 404);
        await lockVisit(c, device.visit_id);
        return queries.updatePhienThietBiForNV49(c, [
          p.sessionId,
          data.guestName ?? null,
          data.phoneNumber ?? null,
          a.id,
        ]);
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
      await queries.listOrdersWithGuest(
        o,
        [
          id === 'KH04' ? a.visitId : (x.query.visitId ?? null),
          status,
          pg.limit + 1,
          pg.offset,
          id === 'NV17' ? (x.query.deviceSessionId ?? null) : null,
        ],
        { staff: id === 'NV17', ascending: x.query.sort === 'receivedAt asc' },
      )
    ).rows;
    for (const r of rows) r.items = await itemProgress(o, r.id);
    return page(x, rows);
  }
  if (id === 'NV18' || id === 'KH06') {
    const order = await queries.findDonGoiMonForNV18(o, [p.orderId]);
    check(order && (id !== 'KH06' || order.visit_id === a.visitId), 'Không thấy đơn', 404);
    const items = await itemProgress(o, order.id);
    const device = order.creator_session_id
      ? await queries.findPhienThietBiForKH02(o, [order.creator_session_id])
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
            deliveries: (await queries.listHieuChinhLuongGiaoForNV18(o, [order.id])).rows,
          }
        : {}),
      exclusions: (await queries.listPhanMonBiLoaiForNV18(o, [order.id])).rows,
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
        const order = await queries.findDonGoiMonForUpdateForKH13(c, [p.orderId]);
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
            const dish = await queries.findMonAnForKH13(db.management, [old.dish_id]);
            check(
              dish && String(dish.content_version) === String(old.dish_content_version_snapshot),
              'Món đã hết hoặc nội dung thay đổi; không tăng phần',
              409,
            );
          }
        }
        for (const i of data.items)
          await queries.updateChiTietDonMonForKH13(c, [i.orderItemId, i.quantity, i.note]);
        await queries.deleteChiTietDonMonForKH13(c, [
          order.id,
          data.items.map((i) => i.orderItemId),
        ]);
        const changed = await queries.updateDonGoiMonForKH13(c, [order.id, data.note]);
        const after = await itemProgress(c, order.id);
        await queries.insertHieuChinhDonChoForKH13(c, [
          order.id,
          a.id,
          JSON.stringify({ order, items }),
          JSON.stringify({ order: changed, items: after }),
        ]);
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
        const order = await queries.findDonGoiMonForNV18(c, [p.orderId]);
        check(order, 'Không thấy đơn', 404);
        await assertMutable(x, c, order.visit_id);
        const result = await queries.updateDonGoiMonForNV20(c, [order.id, a.id, b.reason]);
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
  if (id === 'KH09') return queries.findYeuCauThanhToanForKH09(o, [a.visitId]);
  if (id === 'KH10')
    return o.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
        await lockVisit(c, a.visitId!);
        return (
          (await queries.findYeuCauThanhToanForKH09(c, [a.visitId])) ??
          queries.insertYeuCauThanhToanForKH10(c, [a.visitId, a.id])
        );
      }),
    );
  if (id === 'KH11') return queries.findYeuCauHoTroForKH11(o, [a.visitId]);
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
          (await queries.findYeuCauHoTroForKH12(c, [a.visitId])) ??
          queries.insertYeuCauHoTroForKH12(c, [a.visitId, a.id])
        );
      }),
    );
  if (id === 'NV26' || id === 'NV29') {
    return page(
      x,
      (
        await queries.listVisitRequests(
          o,
          [x.query.visitId ?? null, x.query.status ?? null, pg.limit + 1, pg.offset],
          id === 'NV26',
        )
      ).rows,
    );
  }
  if (['NV27', 'NV28', 'NV30'].includes(id))
    return o.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
        const r = await queries.findVisitRequest(c, [p.requestId], id === 'NV30');
        check(r, 'Không thấy yêu cầu', 404);
        await lockVisit(c, r.visit_id ?? r.luot_buffet_id);
        const row = await queries.transitionVisitRequest(
          c,
          id === 'NV28' ? [p.requestId, a.id, b.note ?? null] : [p.requestId, a.id],
          id,
        );
        check(row, 'Yêu cầu đã đổi trạng thái');
        return row;
      }),
    );
  throw new Error('Unhandled operations contract ' + id);
}
