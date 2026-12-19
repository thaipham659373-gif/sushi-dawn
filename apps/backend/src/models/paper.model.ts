// =============================================================================
// MODEL · Đối chiếu phiếu giấy (khi mất mạng phải ghi tay).
// Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View.
// =============================================================================
import { z } from 'zod';
import { check } from '../utils/errors.js';
import { canonical, decryptReceipt, digest, encryptReceipt } from '../utils/security.js';
import { amount, count, obj, text, uid } from '../validators/ui.js';
import { one } from './db.js';
import * as InvoiceModel from './invoice.model.js';
import * as PaymentModel from './payment.model.js';
import type { UIContext } from './shared/context.js';
import { assertMutable, lockVisit, receipt } from './shared/context.js';

import { operations } from './shared/run.js';

export const commandSchemas = {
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

/** NV45 · Kiểm tra một nghiệp vụ ghi trên phiếu giấy. */
export async function validate(x: UIContext): Promise<any> {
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
  const exists = await one(
    x.db.operations,
    'SELECT * FROM buffet.doi_chieu_giay WHERE ma_doi_chieu=$1',
    [data.offlineReference],
  );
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
    const visit = await one(x.db.operations, 'SELECT * FROM buffet.luot_buffet WHERE ma_id=$1', [
      command.visitId,
    ]);
    if (!visit) issues.push('Không tìm thấy lượt');
    else if (new Date(visit.opened_at) > new Date(data.actualOccurredAt))
      issues.push('Thời điểm giấy trước giờ mở lượt');
  }
  return {
    canCommit: issues.length === 0,
    issues,
    preview: { commandType: data.commandType, actualOccurredAt: data.actualOccurredAt, command },
    note: 'Kiểm tra sơ bộ; khi ghi vẫn khóa và kiểm tra điều kiện/snapshot. Không ghi dữ liệu hoặc in.',
  };
}

/** NV46 · Ghi nghiệp vụ đã đối chiếu phiếu giấy. */
export async function record(x: UIContext): Promise<any> {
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
  const exists = await one(
    x.db.operations,
    'SELECT * FROM buffet.doi_chieu_giay WHERE ma_doi_chieu=$1',
    [data.offlineReference],
  );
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
    const visit = await one(x.db.operations, 'SELECT * FROM buffet.luot_buffet WHERE ma_id=$1', [
      command.visitId,
    ]);
    if (!visit) issues.push('Không tìm thấy lượt');
    else if (new Date(visit.opened_at) > new Date(data.actualOccurredAt))
      issues.push('Thời điểm giấy trước giờ mở lượt');
  }
  check(!issues.length, issues.join('; '));
  if (exists?.status === 'completed') return decryptReceipt(exists.ket_qua_json);
  await x.db.operations.transaction(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
      'paper:' + data.offlineReference,
    ]);
    const row = await one(c, 'SELECT * FROM buffet.doi_chieu_giay WHERE ma_doi_chieu=$1', [
      data.offlineReference,
    ]);
    if (row) {
      check(
        row.staff_id === x.actor.id && Buffer.from(row.noi_dung_hash).equals(hash),
        'Mã giấy đã dùng',
      );
      return;
    }
    await c.query(
      "INSERT INTO buffet.doi_chieu_giay(ma_doi_chieu,nhan_vien_id,loai_lenh,noi_dung_hash,khoa_chong_lap,trang_thai,thuc_te_luc,ly_do) VALUES($1,$2,$3,$4,$5,'processing',$6,$7)",
      [
        data.offlineReference,
        x.actor.id,
        data.commandType,
        hash,
        key,
        data.actualOccurredAt,
        data.reason,
      ],
    );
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
            await one(x.db.management, 'SELECT ma_id FROM buffet.mon_an WHERE ma_id=$1', [
              item.dishId,
            ]),
            'Mã món giấy không tồn tại',
          );
        const order = (await one(
          c,
          "INSERT INTO buffet.don_goi_mon(luot_buffet_id,nhan_vien_nhap_id,nguon_ghi_nhan,ma_doi_chieu_giay,ghi_chu,nhan_don_luc) VALUES($1,$2,'paper',$3,$4,$5) RETURNING *",
          [command.visitId, x.actor.id, data.offlineReference, command.note, data.actualOccurredAt],
        ))!;
        for (const [i, item] of command.items.entries())
          await c.query(
            'INSERT INTO buffet.chi_tiet_don_mon(don_goi_mon_id,luot_buffet_id,mon_an_id,so_dong,ten_mon_chup_luc_dat,quy_cach_phan_chup_luc_dat,phien_ban_noi_dung_chup_luc_dat,so_phan_khach_dat,ghi_chu) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
            [
              order.id,
              command.visitId,
              item.dishId,
              i + 1,
              item.name,
              item.portionSpec,
              item.contentVersion,
              item.quantity,
              item.note,
            ],
          );
        return order;
      }),
    );
  else if (data.commandType === 'checkout')
    result = await InvoiceModel.checkoutFromStaff({
      ...base,
      body: {},
    });
  else if (data.commandType === 'record_payment') {
    const { invoiceId, ...fields } = command;
    result = await PaymentModel.recordFromStaff({
      ...base,
      body: { ...fields, actualReceivedAt: data.actualOccurredAt },
    });
  } else if (data.commandType === 'record_refund') {
    const { paymentId, ...fields } = command;
    result = await PaymentModel.refundFromStaff({
      ...base,
      body: { ...fields, actualRefundedAt: data.actualOccurredAt, reason: data.reason },
    });
  } else
    result = await operations('closeVisit', {
      ...base,
      body: { guestsLeft: true, paperOccurredAt: data.actualOccurredAt },
    });
  await x.db.operations.query(
    "UPDATE buffet.doi_chieu_giay SET trang_thai='completed',ket_qua_json=$2 WHERE ma_doi_chieu=$1",
    [data.offlineReference, JSON.stringify(encryptReceipt(result))],
  );
  return result;
}
