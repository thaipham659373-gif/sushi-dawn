/**
 * GHI CHÚ ĐỌC MÃ — src/services/operations.ts
 * Vai trò: Nghiệp vụ bàn, lượt buffet, vé khách, đơn món và phục vụ.
 * Luồng: Nhận action → đọc hoặc xác định lượt liên quan → kiểm tra quyền/khóa lượt/receipt → áp dụng quy tắc → gọi repository và trả kết quả.
 * Điểm đọc: policyRate, itemProgress, unsettled, operations.
 */
import type { Context } from '../models/context.js';
import type { Connection } from '../models/database.js';
import * as queries from '../repositories/operations.repository.js';
import { check } from '../utils/errors.js';
import { ownVisit } from './authorization.js';
import { assertMutable, lockVisit, paymentRequested, receipt } from './context.js';
import { clearVisitChat } from './visit-chat.js';
export function policyRate(v: any, kind: string, minutes: number, age: string): string {
  const r = v.policy_snapshot.rates.find(
    (r: any) => r.rate_kind === kind && r.duration_minutes === minutes && r.age_category === age,
  );
  check(r, 'Thiếu mức giá trong snapshot');
  return String(r.amount_vnd);
}
async function addTickets(c: Connection, v: any, b: any, actorId: string) {
  let no = Number((await queries.findVeKhachForAddTickets(c, [v.id]))!.n);
  const result = [];
  for (const age of ['adult', 'child'])
    for (let i = 0; i < b[age === 'adult' ? 'adultCount' : 'childCount']; i++)
      result.push(
        await queries.insertVeKhachForAddTickets(c, [
          v.id,
          ++no,
          age,
          v.current_package_minutes,
          policyRate(v, 'package', v.current_package_minutes, age),
          actorId,
          b.paperOccurredAt ?? null,
        ]),
      );
  return result;
}
export async function itemProgress(c: Connection, orderId: string) {
  return (await queries.listHieuChinhLuongGiaoForItemProgress(c, [orderId])).rows;
}
async function finishOrder(c: Connection, orderId: string) {
  const items = await itemProgress(c, orderId);
  if (items.every((i) => i.served + i.excluded_after === i.approved_quantity))
    await queries.updateDonGoiMonForFinishOrder(c, [orderId]);
}
export async function unsettled(c: Connection, visitId: string) {
  return Number((await queries.findDonGoiMonForUnsettled(c, [visitId]))!.n);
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
    if (op === 'tables') return (await queries.listBanAnForTables(o, page)).rows;
    if (op === 'visits') return (await queries.listLuotBuffetForVisits(o, page)).rows;
    if (op === 'visit') {
      const v = await queries.findLuotBuffetForVisit(o, [p.visitId]);
      check(v, 'Không thấy lượt', 404);
      return v;
    }
    if (op === 'tickets')
      return (await queries.listVeKhachForTickets(o, [p.visitId, ...page])).rows;
    if (op === 'devices')
      return (await queries.listPhienThietBiForDevices(o, [p.visitId, ...page])).rows;
    if (op === 'paymentRequests')
      return (await queries.listYeuCauThanhToanForPaymentRequests(o, [p.visitId, ...page])).rows;
    if (op === 'history')
      return {
        guestCorrections: (await queries.listHieuChinhSoKhachForHistory(o, [p.visitId, ...page]))
          .rows,
        timeChanges: (await queries.listThayDoiThoiGianForHistory(o, [p.visitId, ...page])).rows,
      };
    const orders = (await queries.listDonGoiMonForOperations(o, [p.visitId, ...page])).rows;
    for (const order of orders) order.items = await itemProgress(o, order.id);
    return orders;
  }
  // Order/item/device endpoints derive their visit before locking; ownership is rechecked inside.
  let visitId = p.visitId;
  if (p.orderId) visitId = (await queries.findDonGoiMonForOperations(o, [p.orderId]))?.visit_id;
  if (p.itemId) visitId = (await queries.findChiTietDonMonForOperations(o, [p.itemId]))?.visit_id;
  if (p.deliveryId)
    visitId = (await queries.findLanGiaoMonForOperations(o, [p.deliveryId]))?.visit_id;
  if (p.deviceId)
    visitId = (await queries.findPhienThietBiForOperations(o, [p.deviceId]))?.visit_id;
  if (a.kind === 'device') check(visitId === a.visitId, 'Không có quyền truy cập lượt', 403);
  const result = await o.transaction((c) =>
    receipt(c, x, op, async () => {
      if (op === 'createTable') return queries.insertBanAnForCreateTable(c, [b.code, b.label]);
      if (op === 'tableStatus') {
        await queries.listBanAnForUpdateForTableStatus(c, [p.tableId]);
        check(
          !(await queries.findLuotBuffetForTableStatus(c, [p.tableId])),
          'Bàn còn lượt đang mở',
        );
        const t = await queries.updateBanAnForTableStatus(c, [p.tableId, b.active]);
        check(t, 'Không thấy bàn', 404);
        return t;
      }
      if (op === 'openVisit') {
        const table = await queries.findBanAnForUpdateForOpenVisit(c, [p.tableId]);
        check(table, 'Bàn không hoạt động', 404);
        check(!(await queries.findLuotBuffetForTableStatus(c, [p.tableId])), 'Bàn đã có lượt mở');
        const snapshot = await db.management.transaction(async (mc) => {
          await queries.listDatabaseForOpenVisit(mc);
          const policy = await queries.findPhienBanChinhSachForOpenVisit(mc, [
            b.paperOccurredAt ?? null,
          ]);
          check(policy, 'Chưa có chính sách đã công bố');
          policy.rates = (await queries.listMucGiaChinhSachForOpenVisit(mc, [policy.id])).rows;
          policy.promotions = (
            await queries.listKhuyenMaiChinhSachForOpenVisit(mc, [policy.id])
          ).rows;
          return policy;
        });
        const now = b.paperOccurredAt ? new Date(b.paperOccurredAt) : new Date(),
          holiday = snapshot.promotions.some(
            (r: any) => now >= new Date(r.starts_at) && now < new Date(r.ends_at),
          );
        const v = (await queries.insertLuotBuffetForOpenVisit(c, [
          p.tableId,
          snapshot.id,
          JSON.stringify(snapshot),
          holiday,
          b.packageMinutes,
          now,
          new Date(+now + b.packageMinutes * 60000),
          a.id,
          b.paperReference ?? null,
        ]))!;
        return { visit: v, tickets: await addTickets(c, v, b, a.id) };
      }
      check(visitId, 'Không thấy tài nguyên', 404);
      const v = await lockVisit(c, visitId, op !== 'closeVisit');
      if (op === 'closeVisit' && v.status === 'closed') return v;
      if (a.kind === 'device') {
        check(
          await queries.findPhienThietBiForOperations2(c, [a.id, visitId]),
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
        const tickets = (await queries.listVeKhachForUpdateForDepart(c, [visitId, b.ticketIds]))
          .rows;
        check(tickets.length === b.ticketIds.length, 'Có vé không hợp lệ');
        await queries.updateVeKhachForDepart(c, [b.ticketIds, b.paperOccurredAt ?? null]);
        return { departed: b.ticketIds };
      }
      if (op === 'correctTicket') {
        await assertMutable(x, c, visitId);
        const t = await queries.findVeKhachForUpdateForCorrectTicket(c, [p.ticketId, visitId]);
        check(t, 'Không thấy vé', 404);
        check(t.age_category !== b.ageCategory, 'Nhóm tuổi không thay đổi');
        await queries.insertHieuChinhSoKhachForCorrectTicket(c, [
          visitId,
          t.id,
          JSON.stringify(t.age_category),
          JSON.stringify(b.ageCategory),
          b.reason,
          a.id,
        ]);
        await queries.updateVeKhachForCorrectTicket(c, [
          t.id,
          b.ageCategory,
          policyRate(v, 'package', t.initial_package_minutes, b.ageCategory),
        ]);
        const charges = (await queries.listPhiThoiGianVeForUpdateForCorrectTicket(c, [t.id])).rows;
        for (const ch of charges) {
          const prev = await queries.findHieuChinhPhiVeForCorrectTicket(c, [ch.id]);
          const next =
            ch.charge_kind === 'extension'
              ? BigInt(policyRate(v, 'extension', ch.added_minutes, b.ageCategory))
              : BigInt(policyRate(v, 'package', 90, b.ageCategory)) -
                BigInt(policyRate(v, 'package', 60, b.ageCategory));
          await queries.insertHieuChinhPhiVeForCorrectTicket(c, [
            ch.id,
            (prev?.correction_no ?? 0) + 1,
            prev?.amount_after_vnd ?? ch.amount_vnd,
            String(next),
            b.reason,
            JSON.stringify({ age: t.age_category }),
            JSON.stringify({ age: b.ageCategory }),
            a.id,
          ]);
        }
        return { id: t.id, ageCategory: b.ageCategory };
      }
      if (op === 'invalidateTicket') {
        await assertMutable(x, c, visitId);
        const ticket = await queries.findVeKhachForUpdateForCorrectTicket(c, [p.ticketId, visitId]);
        check(ticket, 'Không thấy vé hợp lệ', 404);
        check(
          Number((await queries.findVeKhachForInvalidateTicket(c, [visitId]))!.n) > 1,
          'Không vô hiệu vé cuối cùng qua API này',
        );
        await queries.updateVeKhachForInvalidateTicket(c, [ticket.id, a.id, b.reason]);
        await queries.insertHieuChinhSoKhachForInvalidateTicket(c, [
          visitId,
          ticket.id,
          b.reason,
          a.id,
        ]);
        return { id: ticket.id, invalidated: true };
      }
      if (op === 'handlePaymentRequest') {
        const row = await queries.updateYeuCauThanhToanForHandlePaymentRequest(c, [
          p.requestId,
          visitId,
          a.id,
        ]);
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
            !(await queries.findThayDoiThoiGianForUpgrade(c, [visitId])),
            'Không nâng sau gia hạn',
          );
          minutes = 30;
          pkg = 90;
          after = new Date(+before + 30 * 60000);
        } else after = new Date(Math.max(+before, actionTime) + minutes * 60000);
        let tickets = (await queries.listVeKhachForUpdateForExtend(c, [visitId])).rows;
        if (b.continuingTicketIds) {
          check(
            new Set(b.continuingTicketIds).size === b.continuingTicketIds.length &&
              b.continuingTicketIds.every((id: string) => tickets.some((t) => t.id === id)),
            'Vé tiếp tục không hợp lệ',
          );
          tickets = tickets.filter((t) => b.continuingTicketIds.includes(t.id));
        }
        check(tickets.length, 'Không còn khách tiếp tục dùng');
        const ch = (await queries.insertThayDoiThoiGianForExtend(c, [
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
        ]))!;
        for (const t of tickets) {
          const amount =
            op === 'upgrade'
              ? BigInt(policyRate(v, 'package', 90, t.age_category)) -
                BigInt(policyRate(v, 'package', 60, t.age_category))
              : BigInt(policyRate(v, 'extension', minutes, t.age_category));
          check(amount >= 0n, 'Giá nâng gói không hợp lệ');
          await queries.insertPhiThoiGianVeForExtend(c, [
            visitId,
            ch.id,
            t.id,
            ch.change_kind,
            String(amount),
          ]);
        }
        await queries.updateLuotBuffetForExtend(c, [visitId, pkg, after]);
        return ch;
      }
      if (op === 'revokeDevice') {
        await queries.updatePhienThietBiForRevokeDevice(c, [p.deviceId, a.id, b.reason]);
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
          await queries.listMonAnForCreateOrder(db.management, [b.items.map((i: any) => i.dishId)])
        ).rows;
        check(dishes.length === b.items.length, 'Có món đã hết hoặc ngừng bán');
        for (const i of b.items)
          check(
            String(dishes.find((d) => d.id === i.dishId)!.content_version) === i.contentVersion,
            'Nội dung món đã đổi, cần tải lại menu',
          );
        const order = (await queries.insertDonGoiMonForCreateOrder(c, [visitId, a.id, b.note]))!;
        for (const [idx, i] of b.items.entries()) {
          const d = dishes.find((d) => d.id === i.dishId)!;
          await queries.insertChiTietDonMonForCreateOrder(c, [
            order.id,
            visitId,
            d.id,
            idx + 1,
            d.name,
            d.portion_spec,
            d.content_version,
            i.quantity,
            i.note,
          ]);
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
        const order = await queries.findDonGoiMonForUpdateForCancelOrder(c, [p.orderId]);
        check(order && order.status === 'pending', 'Chỉ hủy đơn chưa duyệt');
        check(order.creator_session_id === a.id, 'Chỉ máy tạo đơn được hủy', 403);
        return queries.updateDonGoiMonForCancelOrder(c, [p.orderId, a.id, b.reason]);
      }
      if (op === 'approve') {
        const order = await queries.findDonGoiMonForUpdateForCancelOrder(c, [p.orderId]);
        check(order?.status === 'pending', 'Đơn không còn chờ duyệt');
        const items = (await queries.listChiTietDonMonForUpdateForApprove(c, [p.orderId])).rows;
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
          await queries.updateChiTietDonMonForApprove(c, [i.id, d.quantity]);
          if (d.quantity < i.requested_quantity) {
            check(d.reason, 'Phần bị loại cần lý do', 400);
            await queries.insertPhanMonBiLoaiForApprove(c, [
              i.id,
              i.requested_quantity - d.quantity,
              d.reason,
              a.id,
            ]);
          }
        }
        for (const dishId of b.soldOutDishIds ?? []) {
          check(
            items.some((i) => i.dish_id === dishId),
            'Món đánh dấu hết không thuộc đơn',
            400,
          );
          await queries.insertHangDoiCapNhatMonForApprove(c, [dishId, a.id]);
        }
        const status = total ? 'approved' : 'rejected';
        await queries.updateDonGoiMonForApprove(c, [order.id, status, a.id]);
        if (total) {
          const printer = await queries.findMayInForApprove(c);
          check(printer, 'Cần cấu hình máy in, có thể dùng simulation');
          await queries.insertCongViecInForApprove(c, [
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
          ]);
        }
        return { id: order.id, status };
      }
      if (op === 'serve' || op === 'exclude' || op === 'correctServing') {
        await assertMutable(x, c, visitId);
        let delivery: any;
        if (op === 'correctServing')
          delivery = await queries.findLanGiaoMonForUpdateForCorrectServing(c, [p.deliveryId]);
        const item = await queries.findChiTietDonMonForUpdateForServe(c, [
          delivery?.order_item_id ?? p.itemId,
        ]);
        check(item, 'Không thấy dòng món', 404);
        const order = await queries.findDonGoiMonForUpdateForCancelOrder(c, [item.order_id]);
        check(order && ['approved', 'completed'].includes(order.status), 'Đơn chưa duyệt');
        const progress = (await itemProgress(c, order.id)).find((i) => i.id === item.id)!;
        if (op === 'correctServing') {
          const prev = await queries.findHieuChinhLuongGiaoForCorrectServing(c, [delivery.id]);
          const old = prev?.quantity_after ?? delivery.quantity;
          if (b.expectedQuantityBefore !== undefined)
            check(old === b.expectedQuantityBefore, 'Số lượng trước đã đổi');
          check(old !== b.quantity, 'Không thay đổi số lượng');
          check(
            progress.served - old + b.quantity + progress.excluded_after <= item.approved_quantity,
            'Vượt lượng cần giao',
          );
          await queries.insertHieuChinhLuongGiaoForCorrectServing(c, [
            delivery.id,
            (prev?.correction_no ?? 0) + 1,
            old,
            b.quantity,
            b.reason,
            a.id,
          ]);
          await queries.updateDonGoiMonForCorrectServing(c, [order.id]);
        } else {
          check(
            progress.served + progress.excluded_after + b.quantity <= item.approved_quantity,
            'Vượt lượng còn phải giao',
          );
          if (op === 'serve')
            await queries.insertLanGiaoMonForServe(c, [
              item.id,
              b.quantity,
              a.id,
              b.servedAt ?? b.paperOccurredAt ?? null,
            ]);
          else await queries.insertPhanMonBiLoaiForServe(c, [item.id, b.quantity, b.reason, a.id]);
        }
        if (op === 'exclude' && b.markDishUnavailable)
          await queries.insertHangDoiCapNhatMonForApprove(c, [item.dish_id, a.id]);
        await finishOrder(c, order.id);
        return { orderId: order.id, items: await itemProgress(c, order.id) };
      }
      if (op === 'requestPayment')
        return (
          (await paymentRequested(c, visitId)) ??
          queries.insertYeuCauThanhToanForRequestPayment(c, [visitId, a.id])
        );
      if (op === 'closeVisit') {
        check((await unsettled(c, visitId)) === 0, 'Còn đơn chưa xử lý');
        const inv = await queries.findHoaDonForCloseVisit(db.finance, [visitId]);
        check(inv, 'Chưa xác nhận thu đủ tiền');
        await queries.updateVeKhachForCloseVisit(c, [visitId]);
        await queries.updatePhienThietBiForCloseVisit(c, [
          visitId,
          a.id,
          b.reason ?? 'Visit closed',
        ]);
        return queries.updateLuotBuffetForCloseVisit(c, [visitId, a.id, b.paperOccurredAt ?? null]);
      }
      throw new Error(`Unknown operations action ${op}`);
    }),
  );
  if (op === 'closeVisit' && visitId) clearVisitChat(visitId);
  return result;
}
