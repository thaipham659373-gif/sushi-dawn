/**
 * GHI CHÚ ĐỌC MÃ — src/services/ui-paper.ts
 * Vai trò: Xem trước và nhập đối chiếu chứng từ giấy.
 * Luồng: Kiểm tra loại lệnh và payload → preview kiểm tra sơ bộ → commit kiểm tra lại, chạy nghiệp vụ và lưu nguồn giấy/biên nhận.
 * Điểm đọc: uiPaper.
 */
import { z } from 'zod';
import type { UIContext } from '../models/context.js';
import * as queries from '../repositories/ui-paper.repository.js';
import { check } from '../utils/errors.js';
import { canonical, decryptReceipt, digest, encryptReceipt } from '../utils/security.js';
import { amount, count, obj, text, uid } from '../validators/ui.js';
import { assertMutable, lockVisit, receipt } from './context.js';
import { operations } from './operations.js';
import { uiFinance } from './ui-finance.js';
const commandSchemas = {
  open_visit: obj({
    tableId: uid,
    adultCount: count,
    childCount: count,
    packageMinutes: z.union([z.literal(60), z.literal(90)]),
  }),
  add_guests: obj({ visitId: uid, adultCount: count, childCount: count }),
  depart_guests: obj({ visitId: uid, ticketIds: z.array(uid).min(1) }),
  time_change: obj({
    visitId: uid,
    kind: z.enum(['upgrade', 'extension']),
    extensionMinutes: z.union([z.literal(30), z.literal(60)]).optional(),
    continuingTicketIds: z.array(uid).min(1),
  }),
  record_order: obj({
    visitId: uid,
    note: z.string().max(1000).default(''),
    items: z
      .array(
        obj({
          dishId: uid,
          name: text,
          portionSpec: text,
          contentVersion: z.string().regex(/^\d+$/).nullable(),
          quantity: z.number().int().positive(),
          note: z.string().max(500).default(''),
        }),
      )
      .min(1),
  }),
  record_delivery: obj({ itemId: uid, quantity: z.number().int().positive() }),
  // Chốt bill không chọn phương thức; mỗi khoản thu (record_payment) tự chọn method.
  checkout: obj({ visitId: uid }),
  record_payment: obj({
    invoiceId: uid,
    expectedCheckoutRevision: z.number().int().positive(),
    method: z.enum(['cash', 'bank_transfer']),
    receivedAmountVnd: amount,
    bankTransactionReference: text.optional(),
    bankFundsVerified: z.literal(true).optional(),
    evidence: z.any().optional(),
  }),
  record_refund: obj({
    paymentId: uid,
    kind: z.enum(['overpayment', 'sale_reduction']),
    method: z.enum(['cash', 'bank_transfer']),
    amountVnd: amount,
    bankTransactionReference: text.optional(),
    evidence: z.any().optional(),
  }),
  close_visit: obj({ visitId: uid, guestsHaveLeft: z.literal(true) }),
};
export async function uiPaper(id: string, x: UIContext) {
  const data = obj({
    offlineReference: text,
    commandType: z.enum([
      'open_visit',
      'add_guests',
      'depart_guests',
      'time_change',
      'record_order',
      'record_delivery',
      'checkout',
      'record_payment',
      'record_refund',
      'close_visit',
    ]),
    command: z.record(z.unknown()),
    actualOccurredAt: z.string().datetime({ offset: true }),
    reason: text,
  }).parse(x.body);
  const command = commandSchemas[data.commandType].parse(data.command) as any;
  check(+new Date(data.actualOccurredAt) <= Date.now(), 'Thời điểm giấy nằm trong tương lai', 422);
  const exists = await queries.findDoiChieuGiayForUiPaper(x.db.operations, [data.offlineReference]);
  const hash = digest(canonical(data)),
    keyBytes = digest('paper:' + data.offlineReference)
      .toString('hex')
      .slice(0, 32);
  const key =
    keyBytes.slice(0, 8) +
    '-' +
    keyBytes.slice(8, 12) +
    '-4' +
    keyBytes.slice(13, 16) +
    '-a' +
    keyBytes.slice(17, 20) +
    '-' +
    keyBytes.slice(20);
  const issues: string[] = [];
  if (exists && (!Buffer.from(exists.noi_dung_hash).equals(hash) || exists.staff_id !== x.actor.id))
    issues.push('Mã phiếu đã được người khác hoặc nội dung khác sử dụng');
  if (command.visitId) {
    const visit = await queries.findLuotBuffetForUiPaper(x.db.operations, [command.visitId]);
    if (!visit) issues.push('Không tìm thấy lượt');
    else if (new Date(visit.opened_at) > new Date(data.actualOccurredAt))
      issues.push('Thời điểm giấy trước giờ mở lượt');
  }
  if (id === 'NV45')
    return {
      canCommit: issues.length === 0,
      issues,
      preview: { commandType: data.commandType, actualOccurredAt: data.actualOccurredAt, command },
      note: 'Kiểm tra sơ bộ; khi ghi vẫn khóa và kiểm tra điều kiện/snapshot. Không ghi dữ liệu hoặc in.',
    };
  check(!issues.length, issues.join('; '));
  if (exists?.status === 'completed') return decryptReceipt(exists.ket_qua_json);
  await x.db.operations.transaction(async (c) => {
    await queries.lockDatabaseForUiPaper(c, ['paper:' + data.offlineReference]);
    const row = await queries.findDoiChieuGiayForUiPaper(c, [data.offlineReference]);
    if (row) {
      check(
        row.staff_id === x.actor.id && Buffer.from(row.noi_dung_hash).equals(hash),
        'Mã giấy đã dùng',
      );
      return;
    }
    await queries.insertDoiChieuGiayForUiPaper(c, [
      data.offlineReference,
      x.actor.id,
      data.commandType,
      hash,
      key,
      data.actualOccurredAt,
      data.reason,
    ]);
  });
  const body = {
    ...command,
    reason: data.reason,
    paperOccurredAt: data.actualOccurredAt,
    paperReference: data.offlineReference,
  };
  const base = {
    ...x,
    key,
    body,
    query: { ...x.query, paperReference: data.offlineReference },
    params: {
      visitId: command.visitId,
      tableId: command.tableId,
      itemId: command.itemId,
      invoiceId: command.invoiceId,
      paymentId: command.paymentId,
    },
  };
  let result: any;
  if (data.commandType === 'open_visit') result = await operations('openVisit', base);
  else if (data.commandType === 'add_guests') result = await operations('addGuests', base);
  else if (data.commandType === 'depart_guests') result = await operations('depart', base);
  else if (data.commandType === 'time_change')
    result = await operations(command.kind === 'upgrade' ? 'upgrade' : 'extend', {
      ...base,
      body: { ...body, minutes: command.extensionMinutes },
    });
  else if (data.commandType === 'record_delivery')
    result = await operations('serve', {
      ...base,
      body: { ...body, servedAt: data.actualOccurredAt },
    });
  else if (data.commandType === 'record_order')
    result = await x.db.operations.transaction((c) =>
      receipt(c, base, 'paperOrder', async () => {
        const visit = await lockVisit(c, command.visitId);
        await assertMutable(x, c, command.visitId);
        check(new Date(data.actualOccurredAt) < new Date(visit.order_deadline), 'Đơn giấy sau hạn');
        check(
          new Set(command.items.map((i: any) => i.dishId)).size === command.items.length,
          'Lặp món',
        );
        for (const item of command.items)
          check(
            await queries.findMonAnForUiPaper(x.db.management, [item.dishId]),
            'Mã món giấy không tồn tại',
          );
        const order = (await queries.insertDonGoiMonForUiPaper(c, [
          command.visitId,
          x.actor.id,
          data.offlineReference,
          command.note,
          data.actualOccurredAt,
        ]))!;
        for (const [i, item] of command.items.entries())
          await queries.insertChiTietDonMonForUiPaper(c, [
            order.id,
            command.visitId,
            item.dishId,
            i + 1,
            item.name,
            item.portionSpec,
            item.contentVersion,
            item.quantity,
            item.note,
          ]);
        return order;
      }),
    );
  else if (data.commandType === 'checkout')
    result = await uiFinance('NV32', {
      ...base,
      body: {},
    });
  else if (data.commandType === 'record_payment') {
    const { invoiceId, ...fields } = command;
    result = await uiFinance('NV36', {
      ...base,
      body: { ...fields, actualReceivedAt: data.actualOccurredAt },
    });
  } else if (data.commandType === 'record_refund') {
    const { paymentId, ...fields } = command;
    result = await uiFinance('NV39', {
      ...base,
      body: { ...fields, actualRefundedAt: data.actualOccurredAt, reason: data.reason },
    });
  } else
    result = await operations('closeVisit', {
      ...base,
      body: { guestsLeft: true, paperOccurredAt: data.actualOccurredAt },
    });
  await queries.updateDoiChieuGiayForUiPaper(x.db.operations, [
    data.offlineReference,
    JSON.stringify(encryptReceipt(result)),
  ]);
  return result;
}
