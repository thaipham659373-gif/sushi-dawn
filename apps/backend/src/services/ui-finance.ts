/**
 * GHI CHÚ ĐỌC MÃ — src/services/ui-finance.ts
 * Vai trò: Chuyển các lệnh thanh toán UI sang nghiệp vụ tài chính.
 * Luồng: Chọn nhánh theo ID → kiểm tra payload/phiên bản → gọi finance → chuẩn bị VietQR/phiếu; thanh toán đủ thì thử đóng lượt và báo kết quả.
 * Điểm đọc: paperPreview, uiFinance.
 */
import { z } from 'zod';
import type { UIContext } from '../models/context.js';
import * as queries from '../repositories/ui-finance.repository.js';
import { ApiError, check } from '../utils/errors.js';
import { vietQr } from '../utils/vietqr.js';
import { amount, obj, text, uid } from '../validators/ui.js';
import { billView, finance } from './finance.js';
import { operations } from './operations.js';
import { invoiceRevision } from './ui-common.js';
export async function paperPreview(x: UIContext) {
  const inv = await queries.findHoaDonForPaperPreview(x.db.finance, [x.params.invoiceId]);
  check(inv, 'Không thấy bill', 404);
  check(
    Number(x.query.checkoutRevision) === inv.checkout_revision,
    'Phiên bản bill cũ',
    409,
    'STALE_INVOICE_REVISION',
  );
  const paid = x.query.documentType === 'paid_receipt';
  check(
    paid ? inv.status === 'paid' : inv.status === 'checkout',
    'Loại phiếu không khớp trạng thái bill',
  );
  const bill = await billView(x, inv.visit_id);
  return {
    document: { ...bill, label: paid ? 'ĐÃ THANH TOÁN' : 'TẠM TÍNH — CHƯA THU ĐỦ' },
    qr: paid
      ? null
      : {
          bankAccount: inv.bank_account_snapshot,
          amountVnd: bill.remainingVnd,
          reference: inv.invoice_code,
          imageUrl: vietQr(inv.bank_account_snapshot, bill.remainingVnd ?? '0', inv.invoice_code),
        },
    amounts: { totalVnd: inv.total_due_vnd, remainingVnd: bill.remainingVnd },
  };
}
export async function uiFinance(id: string, x: UIContext): Promise<any> {
  const { body: b, params: p, db } = x;
  const run = (action: string, body: any = b, params: any = p) =>
    finance(action, {
      ...x,
      body: {
        ...body,
        ...(x.query.paperReference ? { paperReference: x.query.paperReference } : {}),
      },
      params,
    });
  const closePaidVisit = async (payment: any) => {
    try {
      const invoice = await queries.findHoaDonForUiFinance(db.finance, [p.invoiceId]);
      check(invoice, 'Invoice not found', 404);
      await operations('closeVisit', {
        ...x,
        params: { visitId: invoice.visit_id },
        body: { guestsLeft: true, reason: 'Đã thanh toán' },
      });
      return { ...payment, visitClosed: true };
    } catch (error) {
      return {
        ...payment,
        visitClosed: false,
        visitCloseError: error instanceof ApiError ? error.message : 'Could not close visit',
      };
    }
  };
  if (id === 'KH08') {
    const bill = await run('bill', {}, { visitId: x.actor.visitId });
    const refunds = bill.id
      ? (await queries.listKhoanHoanTienForKH08(db.finance, [bill.id])).rows
      : [];
    const excess =
      (bill.payments ?? [])
        .filter((p: any) => p.method === 'bank_transfer')
        .reduce(
          (sum: bigint, p: any) =>
            sum + BigInt(p.received_amount_vnd) - BigInt(p.applied_amount_vnd),
          0n,
        ) -
      refunds
        .filter((r: any) => r.refund_kind === 'excess_change')
        .reduce((sum: bigint, r: any) => sum + BigInt(r.amount_vnd), 0n);
    return { ...bill, refunds, overpaymentPendingVnd: String(excess > 0n ? excess : 0n) };
  }

  if (id === 'NV31') {
    const bill = await run('bill');
    const inv = await queries.findHoaDonForNV31(db.finance, [p.visitId]);
    const bankAccounts = (await queries.listTaiKhoanNhanTienForNV31(db.finance)).rows;
    const payments = inv
      ? (await queries.listHieuChinhKhoanThanhToanForNV31(db.finance, [inv.id])).rows
      : [];
    const attachments = inv
      ? await finance('attachments', {
          ...x,
          params: { invoiceId: inv.id },
          query: { limit: 1000, offset: 0 },
        })
      : [];
    return {
      ...bill,
      checkoutRevision: inv?.checkout_revision,
      paymentMethod: inv?.payment_method,
      bankTransferAvailable: !!inv?.bank_account_id,
      bankAccounts,
      payments,
      attachments,
    };
  }
  if (id === 'NV32') return run('checkout', obj({}).parse(b));
  if (id === 'NV33')
    return run(
      'cancelCheckout',
      obj({ reason: text, expectedCheckoutRevision: z.number().int().positive() }).parse(b),
    );
  if (id === 'NV34') return paperPreview(x);
  if (id === 'NV35') {
    const data = obj({
      documentType: z.enum(['provisional', 'topup']),
      expectedCheckoutRevision: z.number().int().positive(),
      printerId: uid.optional(),
    }).parse(b);
    await db.finance.transaction((c) =>
      invoiceRevision(c, p.invoiceId!, data.expectedCheckoutRevision),
    );
    const printer = data.printerId ?? (await queries.findMayInForNV35(db.operations))?.id;
    check(printer, 'Cần máy in');
    return run('provisional', {
      printerId: printer,
      expectedCheckoutRevision: data.expectedCheckoutRevision,
    });
  }
  if (id === 'NV36') {
    const data = obj({
      expectedCheckoutRevision: z.number().int().positive(),
      method: z.enum(['cash', 'bank_transfer']),
      receivedAmountVnd: amount.refine((s) => BigInt(s) > 0n),
      actualReceivedAt: z.string().datetime({ offset: true }),
      bankTransactionReference: text.optional(),
      bankFundsVerified: z.literal(true).optional(),
      evidence: z.any().optional(),
      evidenceList: z.array(z.any()).optional(),
    }).parse(b);
    check(
      new Date(data.actualReceivedAt).getTime() <= Date.now() + 30000,
      'Giờ thực nhận nằm trong tương lai',
      422,
    );
    if (data.method === 'bank_transfer')
      check(data.bankFundsVerified && data.evidence, 'Cần xác minh tiền vào và chứng từ', 422);
    const recorded = await run('recordPayment', {
      receivedAmount: data.receivedAmountVnd,
      verified: true,
      method: data.method,
      bankReference: data.bankTransactionReference,
      evidence: data.evidence,
      evidenceList: data.evidenceList,
      expectedCheckoutRevision: data.expectedCheckoutRevision,
      actualReceivedAt: data.actualReceivedAt,
      autoFinalize: true,
    });
    return recorded.paidInFull ? closePaidVisit(recorded) : { ...recorded, visitClosed: false };
  }
  if (id === 'NV37')
    return closePaidVisit(
      await run(
        'confirmPayment',
        obj({ expectedCheckoutRevision: z.number().int().positive() }).parse(b),
      ),
    );
  if (id === 'NV38') {
    const data = obj({
      expectedCorrectionNo: z.number().int().min(0),
      receivedAmountAfterVnd: amount,
      cashChangeAfterVnd: amount.optional(),
      actualReceivedAtAfter: z.string().datetime({ offset: true }).optional(),
      bankTransactionReferenceAfter: text.optional(),
      reason: text,
      evidence: z.any().optional(),
      evidenceList: z.array(z.any()).optional(),
    }).parse(b);
    const current = await queries.findKhoanThanhToanHieuLucForNV38(db.finance, [p.paymentId]);
    check(current, 'Không thấy khoản thu', 404);
    check(
      !data.actualReceivedAtAfter ||
        +new Date(data.actualReceivedAtAfter) === +new Date(current.actual_received_at),
      'Thay ngày ghi nhận cần đối chiếu tài chính riêng; không tự dời doanh thu',
      409,
      'RECONCILIATION_REQUIRED',
    );
    check(
      !data.bankTransactionReferenceAfter ||
        data.bankTransactionReferenceAfter === current.bank_transaction_reference,
      'Không thay tham chiếu giao dịch gốc bằng một giao dịch khác',
      409,
      'RECONCILIATION_REQUIRED',
    );
    if (data.cashChangeAfterVnd !== undefined)
      check(
        BigInt(data.cashChangeAfterVnd) ===
          (current.method === 'cash'
            ? BigInt(data.receivedAmountAfterVnd) - BigInt(current.applied_amount_vnd)
            : 0n),
        'Tiền thừa không khớp',
      );
    return run('correctPayment', {
      receivedAmount: data.receivedAmountAfterVnd,
      reason: data.reason,
      expectedCorrectionNo: data.expectedCorrectionNo,
      evidence: data.evidence,
      evidenceList: data.evidenceList,
    });
  }
  if (id === 'NV39') {
    const data = obj({
      kind: z.enum(['overpayment', 'sale_reduction', 'excess_change']),
      amountVnd: amount.refine((v) => BigInt(v) > 0n),
      method: z.enum(['cash', 'bank_transfer']),
      actualRefundedAt: z.string().datetime({ offset: true }),
      reason: text,
      bankTransactionReference: text.optional(),
      evidence: z.any().optional(),
      evidenceList: z.array(z.any()).optional(),
    }).parse(b);
    const pay = await queries.findKhoanThanhToanForNV39(db.finance, [p.paymentId]);
    check(pay && pay.method === data.method, 'Hoàn phải cùng phương thức khoản thu');
    check(
      new Date(data.actualRefundedAt).getTime() <= Date.now() + 30000,
      'Giờ hoàn nằm trong tương lai',
      422,
    );
    return run('refund', {
      kind: data.kind === 'overpayment' ? 'excess_change' : data.kind,
      amount: data.amountVnd,
      reason: data.reason,
      bankReference: data.bankTransactionReference,
      evidence: data.evidence,
      evidenceList: data.evidenceList,
      actualRefundedAt: data.actualRefundedAt,
    });
  }
  throw new Error('Unhandled finance contract ' + id);
}
