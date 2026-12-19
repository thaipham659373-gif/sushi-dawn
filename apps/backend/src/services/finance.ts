/**
 * GHI CHÚ ĐỌC MÃ — src/services/finance.ts
 * Vai trò: Nghiệp vụ hóa đơn, ghi nhận tiền, hoàn tiền và yêu cầu in bill.
 * Luồng: Đọc bill hoặc nhận lệnh → khóa lượt operations → giao dịch finance kiểm tra phiên bản/số tiền → lưu dữ liệu và outbox → trả kết quả.
 * Điểm đọc: billView, finance.
 */
import { randomUUID } from 'node:crypto';
import type { Context } from '../models/context.js';
import type { Connection } from '../models/database.js';
import * as queries from '../repositories/finance.repository.js';
import { check } from '../utils/errors.js';
import { money, paymentSplit, priceBill } from '../utils/money.js';
import { vietQr } from '../utils/vietqr.js';
import { ownVisit } from './authorization.js';
import { lockVisit, receipt } from './context.js';
import { unsettled } from './operations.js';
import { evidence } from './storage.js';
import { clearVisitChat } from './visit-chat.js';
async function guestInfo(c: Connection, visitId: string, deviceId?: string) {
  const guests = (await queries.listPhienThietBiForGuestInfo(c, [visitId, deviceId ?? null])).rows;
  if (guests.length !== 1 || (deviceId && guests[0]!.id !== deviceId))
    return { count: guests.length };
  return { name: guests[0]!.guest_name, phoneNumber: guests[0]!.phone_number };
}

async function printedGuestInfo(c: Connection, invoiceId: string, revision: number) {
  const job = await queries.findHangDoiChuyenInForPrintedGuestInfo(c, [invoiceId, revision]);
  return job?.guest_print_payload?.guestInfo;
}

export async function billView(x: Context, visitId: string) {
  const inv = await queries.findHoaDonForBillView(x.db.finance, [visitId]);
  if (!inv || inv.status === 'draft') {
    const v = await queries.findLuotBuffetForBillView(x.db.operations, [visitId]);
    check(v, 'Không thấy lượt', 404);
    const tickets = (await queries.listVeKhachForBillView(x.db.operations, [visitId])).rows;
    const charges = (await queries.listHieuChinhPhiVeForBillView(x.db.operations, [visitId])).rows;
    return {
      status: 'draft',
      visitId,
      guestInfo: await guestInfo(
        x.db.operations,
        visitId,
        x.actor.kind === 'device' ? x.actor.id : undefined,
      ),
      ...priceBill(tickets, charges, v.holiday_eligible_at_open),
    };
  }
  const items = (
    await queries.listChiTietHoaDonForBillView(x.db.finance, [inv.id, inv.checkout_revision])
  ).rows;
  const payments = (await queries.listKhoanThanhToanHieuLucForBillView(x.db.finance, [inv.id]))
    .rows;
  const deviceId = x.actor.kind === 'device' ? x.actor.id : undefined;
  const snapshot =
    inv.status === 'paid' && !deviceId
      ? await printedGuestInfo(x.db.finance, inv.id, inv.checkout_revision)
      : undefined;
  return {
    guestInfo: snapshot ?? (await guestInfo(x.db.operations, visitId, deviceId)),
    id: inv.id,
    visitId,
    status: inv.status,
    invoiceCode: inv.invoice_code,
    totalDueVnd: inv.total_due_vnd,
    paidInFullAt: inv.paid_in_full_at,
    items,
    payments,
    remainingVnd: String(
      money(inv.total_due_vnd) - payments.reduce((s, p) => s + money(p.applied_amount_vnd), 0n),
    ),
  };
}
export async function finance(op: string, x: Context): Promise<any> {
  const { db, params: p, body: b, actor: a } = x,
    f = db.finance;
  if (op === 'bill') {
    ownVisit(x);
    return billView(x, p.visitId!);
  }
  if (op === 'banks')
    return (await queries.listTaiKhoanNhanTienForBanks(f, [x.query.limit, x.query.offset])).rows;
  if (op === 'invoices')
    return (await queries.listHoaDonForInvoices(f, [x.query.limit, x.query.offset])).rows;
  if (op === 'attachments')
    return (
      await queries.listTepChungTuForAttachments(f, [p.invoiceId, x.query.limit, x.query.offset])
    ).rows;
  if (op === 'createBank')
    return f.transaction((c) =>
      receipt(c, x, op, () =>
        queries.insertTaiKhoanNhanTienForCreateBank(c, [
          b.bankName,
          b.accountNumber,
          b.accountHolder,
        ]),
      ),
    );
  let visitId = p.visitId;
  if (p.invoiceId) visitId = (await queries.findHoaDonForFinance(f, [p.invoiceId]))?.visit_id;
  if (p.paymentId)
    visitId = (await queries.findKhoanThanhToanForFinance(f, [p.paymentId]))?.visit_id;
  check(visitId, 'Không thấy bill/lượt', 404);
  // All mutations affecting ordering/billing acquire the operations visit row first.
  // Finance commits while that lock is held; this is NOT a distributed transaction.
  return db.operations.transaction(async (oc) => {
    const v = await lockVisit(oc, visitId!, false);
    const result = await f.transaction((c) =>
      receipt(c, x, op, async () => {
        const confirmPayment = async (expectedCheckoutRevision: number) => {
          const inv = await queries.findHoaDonForUpdateForFinance(c, [p.invoiceId]);
          check(inv, 'Không thấy bill', 404);
          check(
            inv.checkout_revision === expectedCheckoutRevision,
            'Phiên bản chốt đã đổi',
            409,
            'STALE_INVOICE_REVISION',
          );
          check(['checkout', 'paid'].includes(inv.status), 'Bill chưa chốt');
          const sum = await queries.findKhoanThanhToanHieuLucForFinance(c, [inv.id]);
          check(
            money(sum!.n) >= money(inv.total_due_vnd),
            'Chưa nhận đủ tiền',
            409,
            'INSUFFICIENT_PAYMENT',
          );
          const printer = await queries.findMayInForFinance(oc);
          check(printer, 'Chưa cấu hình máy in');
          if (inv.status !== 'paid') {
            await queries.updateHoaDonForFinance(c, [inv.id, a.id]);
            await queries.insertSuKienHoaDonForFinance(c, [inv.id, inv.checkout_revision, a.id]);
          }
          let job = await queries.findHangDoiChuyenInForFinance(c, [inv.id, inv.checkout_revision]);
          if (!job) {
            const items = (
              await queries.listChiTietHoaDonForFinance(c, [inv.id, inv.checkout_revision])
            ).rows;
            job = await queries.insertHangDoiChuyenInForFinance(c, [
              inv.id,
              inv.checkout_revision,
              printer.id,
              JSON.stringify({
                invoiceId: inv.id,
                invoiceCode: inv.invoice_code,
                status: 'paid',
                guestInfo: await guestInfo(oc, visitId!),
                totalDueVnd: inv.total_due_vnd,
                remainingVnd: '0',
                items,
                payments: (await queries.listEffectivePaymentsForReceipt(c, [inv.id])).rows,
              }),
              a.id,
            ]);
          }
          return { invoice: { id: inv.id, status: 'paid' }, receiptPrintJob: job };
        };
        if (op === 'checkout') {
          check(v.status === 'open', 'Lượt đã đóng');
          check((await unsettled(oc, visitId!)) === 0, 'Còn đơn hoặc phần món chưa xử lý');
          const current = await queries.findHoaDonForUpdateForCheckout(c, [visitId]);
          check(!current || current.status === 'draft', 'Bill đã chốt');
          const bank =
            b.method === 'bank_transfer'
              ? await queries.findTaiKhoanNhanTienForCheckout(c, [b.bankAccountId ?? null])
              : b.method === undefined
                ? await queries.findTaiKhoanNhanTienForCheckout2(c)
                : null;
          if (b.method === 'bank_transfer')
            check(bank, 'Receiving bank account is unavailable', 409, 'BANK_ACCOUNT_REQUIRED');
          const tickets = (await queries.listVeKhachForBillView(oc, [visitId])).rows;
          const charges = (await queries.listHieuChinhPhiVeForBillView(oc, [visitId])).rows;
          const pricing = priceBill(tickets, charges, v.holiday_eligible_at_open);
          check(pricing.items.length, 'Lượt không có vé hợp lệ');
          let inv = current;
          if (!inv)
            inv = await queries.insertHoaDonForCheckout(c, [
              visitId,
              'SD' + randomUUID().replaceAll('-', '').toUpperCase(),
            ]);
          const rev = inv!.checkout_revision + 1,
            zero = money(pricing.total) === 0n;
          inv = await queries.updateHoaDonForCheckout(c, [
            inv!.id,
            zero ? 'paid' : 'checkout',
            rev,
            pricing.total,
            JSON.stringify(pricing),
            b.method ?? null,
            a.id,
            bank?.id ?? null,
            bank
              ? JSON.stringify({
                  bankName: bank.bank_name,
                  bankBin: bank.bank_bin,
                  accountNumber: bank.account_number,
                  accountHolder: bank.account_holder,
                })
              : null,
            zero,
          ]);
          for (const i of pricing.items)
            await queries.insertChiTietHoaDonForCheckout(c, [
              inv!.id,
              visitId,
              rev,
              i.ticket_id,
              i.item_kind,
              i.description,
              i.amount_vnd,
              i.source_id,
            ]);
          await queries.insertSuKienHoaDonForCheckout(c, [
            inv!.id,
            rev,
            JSON.stringify({ total: pricing.total }),
            a.id,
          ]);
          return inv;
        }
        if (op === 'cancelCheckout') {
          const inv = await queries.findHoaDonForUpdateForFinance(c, [p.invoiceId]);
          check(inv?.status === 'checkout', 'Bill không đang chốt');
          if (b.expectedCheckoutRevision !== undefined)
            check(
              inv.checkout_revision === b.expectedCheckoutRevision,
              'Phiên bản bill đã thay đổi',
              409,
              'STALE_INVOICE_REVISION',
            );
          check(
            !(await queries.findKhoanThanhToanForCancelCheckout(c, [inv.id])),
            'Đã nhận tiền, không được hủy chốt',
          );
          await queries.updateHoaDonForCancelCheckout(c, [inv.id]);
          await queries.insertSuKienHoaDonForCancelCheckout(c, [
            inv.id,
            inv.checkout_revision,
            JSON.stringify({ reason: b.reason }),
            a.id,
          ]);
          return { id: inv.id, status: 'draft' };
        }
        if (op === 'recordPayment') {
          const inv = await queries.findHoaDonForUpdateForFinance(c, [p.invoiceId]);
          check(inv?.status === 'checkout', 'Bill không đang chờ thu');
          if (b.expectedCheckoutRevision !== undefined)
            check(
              inv.checkout_revision === b.expectedCheckoutRevision,
              'Phiên bản bill đã thay đổi',
              409,
              'STALE_INVOICE_REVISION',
            );
          const method = b.method ?? inv.payment_method;
          check(
            method === 'cash' || method === 'bank_transfer',
            'Select a payment method',
            422,
            'PAYMENT_METHOD_REQUIRED',
          );
          if (method === 'bank_transfer')
            check(
              inv.bank_account_id && inv.bank_account_snapshot,
              'Receiving bank account is missing from this invoice',
              409,
              'BANK_ACCOUNT_REQUIRED',
            );
          const sum = await queries.findKhoanThanhToanHieuLucForFinance(c, [inv.id]);
          const remaining = money(inv.total_due_vnd) - money(sum!.n);
          const received = money(b.receivedAmount),
            split = paymentSplit(received, remaining, method);
          if (method === 'bank_transfer')
            check(
              b.bankReference && b.evidence,
              'Chuyển khoản cần mã giao dịch và ảnh chứng từ',
              400,
            );
          const payment = (await queries.insertKhoanThanhToanForRecordPayment(c, [
            inv.id,
            inv.checkout_revision,
            method,
            String(received),
            String(split.change),
            String(split.applied),
            method === 'bank_transfer' ? inv.bank_account_id : null,
            method === 'bank_transfer' ? b.bankReference : null,
            a.id,
            b.actualReceivedAt ?? b.actualRefundedAt ?? null,
            b.paperReference ?? null,
          ]))!;
          if (method === 'bank_transfer') {
            await evidence(c, b.evidence, 'payment_id', payment.id, a.id);
            for (const image of b.evidenceList ?? [])
              await evidence(c, image, 'payment_id', payment.id, a.id);
          }
          await queries.insertSuKienHoaDonForRecordPayment(c, [
            inv.id,
            inv.checkout_revision,
            JSON.stringify({ paymentId: payment.id }),
            a.id,
          ]);
          if (split.applied === remaining && b.autoFinalize) {
            return {
              payment,
              paidInFull: true,
              remainingVnd: '0',
              ...(await confirmPayment(inv.checkout_revision)),
            };
          }
          if (split.applied === remaining && !b.deferPaid) {
            await queries.updateHoaDonForFinance(c, [inv.id, a.id]);
            await queries.insertSuKienHoaDonForFinance(c, [inv.id, inv.checkout_revision, a.id]);
          }
          return {
            payment,
            paidInFull: split.applied === remaining && !b.deferPaid,
            remainingVnd: String(remaining - split.applied),
          };
        }
        if (op === 'confirmPayment') return confirmPayment(b.expectedCheckoutRevision);
        if (op === 'correctPayment') {
          const original = await queries.findKhoanThanhToanForUpdateForCorrectPayment(c, [
            p.paymentId,
          ]);
          check(original, 'Không thấy khoản thu', 404);
          const current = (await queries.findKhoanThanhToanHieuLucForCorrectPayment(c, [
            p.paymentId,
          ]))!;
          const received = money(b.receivedAmount),
            applied = money(current.applied_amount_vnd);
          check(received >= applied, 'Số thực nhận không được thấp hơn số đã áp dụng bill');
          check(received !== money(current.received_amount_vnd), 'Số tiền không thay đổi');
          const prior = await queries.findHieuChinhKhoanThanhToanForCorrectPayment(c, [
            p.paymentId,
          ]);
          if (b.expectedCorrectionNo !== undefined)
            check(
              (prior?.correction_no ?? 0) === b.expectedCorrectionNo,
              'Lần hiệu chỉnh đã thay đổi',
            );
          const refunded = await queries.findKhoanHoanTienForCorrectPayment(c, [p.paymentId]);
          if (current.method === 'bank_transfer')
            check(
              received - applied >= money(refunded!.n),
              'Số sửa không đủ bao phủ khoản đã hoàn thừa',
            );
          const correction = await queries.insertHieuChinhKhoanThanhToanForCorrectPayment(c, [
            current.id,
            current.invoice_id,
            current.method,
            (prior?.correction_no ?? 0) + 1,
            current.received_amount_vnd,
            String(received),
            current.cash_change_vnd,
            current.method === 'cash' ? String(received - applied) : '0',
            current.applied_amount_vnd,
            b.reason,
            a.id,
          ]);
          if (b.evidence) {
            await evidence(c, b.evidence, 'payment_id', original.id, a.id);
            for (const file of b.evidenceList ?? [])
              await evidence(c, file, 'payment_id', original.id, a.id);
          }
          return correction;
        }
        if (op === 'refund') {
          await queries.listKhoanThanhToanForUpdateForRefund(c, [p.paymentId]);
          const pay = await queries.findKhoanThanhToanHieuLucForCorrectPayment(c, [p.paymentId]);
          check(pay, 'Không thấy khoản thu', 404);
          const inv = await queries.findHoaDonForUpdateForFinance(c, [pay.invoice_id]);
          check(inv?.status === 'paid', 'Chỉ hoàn khi bill đã thu đủ');
          const sums = (await queries.listKhoanHoanTienForRefund(c, [pay.id])).rows;
          const refunded = money(sums.find((s) => s.refund_kind === b.kind)?.n ?? 0);
          const ceiling =
            b.kind === 'excess_change'
              ? money(pay.received_amount_vnd) -
                money(pay.applied_amount_vnd) -
                money(pay.cash_change_vnd)
              : money(pay.applied_amount_vnd);
          check(money(b.amount) + refunded <= ceiling, 'Số hoàn vượt khoản được phép');
          if (pay.method === 'bank_transfer')
            check(b.bankReference && b.evidence, 'Hoàn chuyển khoản cần mã giao dịch và ảnh', 400);
          const refund = (await queries.insertKhoanHoanTienForRefund(c, [
            pay.id,
            pay.invoice_id,
            pay.method,
            b.kind,
            b.amount,
            b.reason,
            pay.bank_account_id,
            b.bankReference ?? null,
            a.id,
            b.actualReceivedAt ?? b.actualRefundedAt ?? null,
            b.paperReference ?? null,
          ]))!;
          if (pay.method === 'bank_transfer') {
            await evidence(c, b.evidence, 'refund_id', refund.id, a.id);
            for (const image of b.evidenceList ?? [])
              await evidence(c, image, 'refund_id', refund.id, a.id);
          }
          return refund;
        }
        if (op === 'provisional' || op === 'paidBill') {
          const inv = await queries.findHoaDonForUpdateForFinance(c, [p.invoiceId]);
          check(inv, 'Không thấy bill', 404);
          if (b.expectedCheckoutRevision !== undefined)
            check(
              inv.checkout_revision === b.expectedCheckoutRevision,
              'Phiên bản bill đã đổi',
              409,
              'STALE_INVOICE_REVISION',
            );
          check(
            op === 'paidBill' ? inv.status === 'paid' : inv.status === 'checkout',
            'Trạng thái không phù hợp loại phiếu',
          );
          check(await queries.findMayInForProvisional(oc, [b.printerId]), 'Máy in không hoạt động');
          const sum = await queries.findKhoanThanhToanForProvisional(c, [inv.id]);
          const snapshot = {
            invoiceCode: inv.invoice_code,
            invoiceId: inv.id,
            status: inv.status,
            totalDueVnd: inv.total_due_vnd,
            remainingVnd: String(money(inv.total_due_vnd) - money(sum!.n)),
            guestInfo:
              op === 'paidBill'
                ? ((await printedGuestInfo(c, inv.id, inv.checkout_revision)) ??
                  (await guestInfo(oc, visitId!)))
                : await guestInfo(oc, visitId!),
            bank: op === 'provisional' ? inv.bank_account_snapshot : undefined,
            items: (await queries.listChiTietHoaDonForFinance(c, [inv.id, inv.checkout_revision]))
              .rows,
            payments: (await queries.listKhoanThanhToanForProvisional(c, [inv.id])).rows,
          };
          const remaining = snapshot.remainingVnd;
          Object.assign(snapshot, {
            qrImageUrl:
              op === 'provisional'
                ? vietQr(inv.bank_account_snapshot, remaining, inv.invoice_code)
                : null,
          });
          check(
            !(await queries.findHangDoiChuyenInForProvisional(c, [
              inv.id,
              inv.checkout_revision,
              op === 'provisional' ? 'payment_provisional' : 'payment_bill',
              snapshot.remainingVnd,
            ])),
            'Phiếu đã được yêu cầu; in lại phải dùng endpoint reprint và ghi lý do',
          );
          // Outbox commits with finance; dispatcher can retry delivery to operations safely.
          return queries.insertHangDoiChuyenInForProvisional(c, [
            inv.id,
            inv.checkout_revision,
            b.printerId,
            op === 'provisional' ? 'payment_provisional' : 'payment_bill',
            JSON.stringify(snapshot),
            a.id,
          ]);
        }
        throw new Error(`Unknown finance operation ${op}`);
      }),
    );
    if (op === 'confirmPayment' || (op === 'recordPayment' && result.paidInFull))
      clearVisitChat(visitId!);
    return result;
  });
}
