import { vietQr } from '../utils/vietqr.js';
import { z } from 'zod';
import type { UIContext } from './ui-common.js';
import { invoiceRevision } from './ui-common.js';
import { obj, text, amount, uid } from '../validators/ui.js';
import { finance, billView } from './finance.js';
import { one } from '../repositories/database.js';
import { operations } from './operations.js';
import { ApiError, check } from '../utils/errors.js';
export async function paperPreview(x: UIContext) {
  const inv = await one(x.db.finance, 'SELECT * FROM buffet.hoa_don WHERE ma_id=$1', [
    x.params.invoiceId,
  ]);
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
      const invoice = await one(
        db.finance,
        'SELECT luot_buffet_id FROM buffet.hoa_don WHERE ma_id=$1',
        [p.invoiceId],
      );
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
      ? (
          await db.finance.query(
            'SELECT loai_hoan_tien,so_tien_vnd,thuc_hoan_luc FROM buffet.khoan_hoan_tien WHERE hoa_don_id=$1 ORDER BY thuc_hoan_luc',
            [bill.id],
          )
        ).rows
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
    const inv = await one(
      db.finance,
      'SELECT ma_id,phien_ban_chot_bill,phuong_thuc_thanh_toan,tai_khoan_nhan_tien_id FROM buffet.hoa_don WHERE luot_buffet_id=$1',
      [p.visitId],
    );
    const bankAccounts = (
      await db.finance.query(
        'SELECT ma_id,ten_ngan_hang,ma_bin_ngan_hang,so_tai_khoan,chu_tai_khoan FROM buffet.tai_khoan_nhan_tien WHERE dang_hoat_dong ORDER BY tao_luc',
      )
    ).rows;
    const payments = inv
      ? (
          await db.finance.query(
            'SELECT p.ma_id,p.phuong_thuc,p.so_tien_thuc_nhan_vnd,p.tien_thua_vnd,p.so_tien_ap_dung_vnd,p.thuc_nhan_luc,COALESCE((SELECT max(lan_hieu_chinh) FROM buffet.hieu_chinh_khoan_thanh_toan c WHERE c.khoan_thanh_toan_id=p.ma_id),0)::int AS correction_no FROM buffet.khoan_thanh_toan_hieu_luc p WHERE p.hoa_don_id=$1 ORDER BY p.thuc_nhan_luc',
            [inv.id],
          )
        ).rows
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
    const printer =
      data.printerId ??
      (
        await one(
          db.operations,
          'SELECT ma_id FROM buffet.may_in WHERE dang_hoat_dong ORDER BY tao_luc LIMIT 1',
        )
      )?.id;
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
    const current = await one(
      db.finance,
      'SELECT * FROM buffet.khoan_thanh_toan_hieu_luc WHERE ma_id=$1',
      [p.paymentId],
    );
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
    const pay = await one(
      db.finance,
      'SELECT phuong_thuc FROM buffet.khoan_thanh_toan WHERE ma_id=$1',
      [p.paymentId],
    );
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
