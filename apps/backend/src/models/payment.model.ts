// =============================================================================
// MODEL · Khoản thu: ghi nhận, xác nhận đủ, sửa, hoàn tiền.
// Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View.
// Khóa: mọi thao tác ảnh hưởng gọi món / bill đều khóa dòng lượt ở CSDL operations trước.
// All mutations affecting ordering/billing acquire the operations visit row first.
// Finance commits while that lock is held; this is NOT a distributed transaction.
// =============================================================================
import { z } from 'zod';
import { ApiError, check } from '../utils/errors.js';
import { money, paymentSplit } from '../utils/money.js';
import { amount, obj, text } from '../validators/ui.js';
import type { Connection } from './db.js';
import { one } from './db.js';
import type { Context, UIContext } from './shared/context.js';
import { billVisitId, lockVisit, receipt } from './shared/context.js';

import { clearVisitChat } from './chat.model.js';
import { evidence } from './file-storage.model.js';
import { guestInfo } from './invoice.model.js';
import { operations, runFinance } from './shared/run.js';

/** Xác nhận bill đã thu đủ: đổi trạng thái, xếp lệnh in bill thanh toán. */
export async function confirmPaidInFull(
  c: Connection,
  oc: Connection,
  x: Context,
  visitId: string,
  expectedCheckoutRevision: number,
) {
  const { params: p, actor: a } = x;
  const inv = await one(c, 'SELECT * FROM buffet.hoa_don WHERE ma_id=$1 FOR UPDATE', [p.invoiceId]);
  check(inv, 'Không thấy bill', 404);
  check(
    inv.checkout_revision === expectedCheckoutRevision,
    'Phiên bản chốt đã đổi',
    409,
    'STALE_INVOICE_REVISION',
  );
  check(['checkout', 'paid'].includes(inv.status), 'Bill chưa chốt');
  const sum = await one(
    c,
    'SELECT COALESCE(sum(so_tien_ap_dung_vnd),0) AS n FROM buffet.khoan_thanh_toan_hieu_luc WHERE hoa_don_id=$1',
    [inv.id],
  );
  check(
    money(sum!.n) >= money(inv.total_due_vnd),
    'Chưa nhận đủ tiền',
    409,
    'INSUFFICIENT_PAYMENT',
  );
  const printer = await one(
    oc,
    'SELECT ma_id FROM buffet.may_in WHERE dang_hoat_dong ORDER BY tao_luc LIMIT 1',
  );
  check(printer, 'Chưa cấu hình máy in');
  if (inv.status !== 'paid') {
    await c.query(
      "UPDATE buffet.hoa_don SET trang_thai='paid',thu_du_luc=clock_timestamp(),nguoi_xac_nhan_thu_du_id=$2 WHERE ma_id=$1",
      [inv.id, a.id],
    );
    await c.query(
      "INSERT INTO buffet.su_kien_hoa_don(hoa_don_id,phien_ban_chot_bill,loai_su_kien,chi_tiet_json,nhan_vien_id) VALUES($1,$2,'paid_in_full','{}',$3)",
      [inv.id, inv.checkout_revision, a.id],
    );
  }
  let job = await one(
    c,
    "SELECT ma_id,trang_thai FROM buffet.hang_doi_chuyen_in WHERE hoa_don_id=$1 AND phien_ban_hoa_don=$2 AND loai_tai_lieu='payment_bill'",
    [inv.id, inv.checkout_revision],
  );
  if (!job) {
    const items = (
      await c.query(
        'SELECT mo_ta,so_tien_vnd FROM buffet.chi_tiet_hoa_don WHERE hoa_don_id=$1 AND phien_ban_chot_bill=$2',
        [inv.id, inv.checkout_revision],
      )
    ).rows;
    job = await one(
      c,
      "INSERT INTO buffet.hang_doi_chuyen_in(hoa_don_id,phien_ban_hoa_don,may_in_id,loai_tai_lieu,noi_dung_in_chup_luc_tao_json,nguoi_yeu_cau_id) VALUES($1,$2,$3,'payment_bill',$4,$5) RETURNING ma_id,trang_thai",
      [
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
          payments: (
            await c.query(
              'SELECT phuong_thuc,so_tien_thuc_nhan_vnd,tien_thua_vnd,so_tien_ap_dung_vnd FROM buffet.khoan_thanh_toan_hieu_luc WHERE hoa_don_id=$1',
              [inv.id],
            )
          ).rows,
        }),
        a.id,
      ],
    );
  }
  return { invoice: { id: inv.id, status: 'paid' }, receiptPrintJob: job };
}

/** Thu đủ tiền thì đóng lượt luôn (không được thì báo lý do, tiền vẫn ghi nhận). */
export async function closeVisitIfPaid(x: UIContext, payment: any) {
  const { db, params: p } = x;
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
}

/** Ghi khoản tiền thực nhận. (thao tác 'recordPayment') */
export async function record(x: Context): Promise<any> {
  const { db, params: p, body: b, actor: a } = x,
    f = db.finance;
  const visitId = await billVisitId(x);
  return db.operations.transaction(async (oc) => {
    await lockVisit(oc, visitId!, false);
    const result = await f.transaction((c) =>
      receipt(c, x, 'recordPayment', async () => {
        const inv = await one(c, 'SELECT * FROM buffet.hoa_don WHERE ma_id=$1 FOR UPDATE', [
          p.invoiceId,
        ]);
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
        const sum = await one(
          c,
          'SELECT COALESCE(sum(so_tien_ap_dung_vnd),0) AS n FROM buffet.khoan_thanh_toan_hieu_luc WHERE hoa_don_id=$1',
          [inv.id],
        );
        const remaining = money(inv.total_due_vnd) - money(sum!.n);
        const received = money(b.receivedAmount),
          split = paymentSplit(received, remaining, method);
        if (method === 'bank_transfer')
          check(
            b.bankReference && b.evidence,
            'Chuyển khoản cần mã giao dịch và ảnh chứng từ',
            400,
          );
        const payment = (await one(
          c,
          `INSERT INTO buffet.khoan_thanh_toan(hoa_don_id,phien_ban_chot_bill,phuong_thuc,so_tien_thuc_nhan_vnd,tien_thua_vnd,so_tien_ap_dung_vnd,tai_khoan_nhan_tien_id,ma_giao_dich_ngan_hang,thuc_nhan_luc,nguoi_xac_nhan_id,nguon_ghi_nhan,ma_doi_chieu_giay) VALUES($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($10::timestamptz,clock_timestamp()),$9,CASE WHEN $11::text IS NULL THEN 'live' ELSE 'paper' END,$11) RETURNING *`,
          [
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
          ],
        ))!;
        if (method === 'bank_transfer') {
          await evidence(c, b.evidence, 'payment_id', payment.id, a.id);
          for (const image of b.evidenceList ?? [])
            await evidence(c, image, 'payment_id', payment.id, a.id);
        }

        await c.query(
          "INSERT INTO buffet.su_kien_hoa_don(hoa_don_id,phien_ban_chot_bill,loai_su_kien,chi_tiet_json,nhan_vien_id) VALUES($1,$2,'payment_recorded',$3,$4)",
          [inv.id, inv.checkout_revision, JSON.stringify({ paymentId: payment.id }), a.id],
        );
        if (split.applied === remaining && b.autoFinalize) {
          return {
            payment,
            paidInFull: true,
            remainingVnd: '0',
            ...(await confirmPaidInFull(c, oc, x, visitId, inv.checkout_revision)),
          };
        }

        if (split.applied === remaining && !b.deferPaid) {
          await c.query(
            "UPDATE buffet.hoa_don SET trang_thai='paid',thu_du_luc=clock_timestamp(),nguoi_xac_nhan_thu_du_id=$2 WHERE ma_id=$1",
            [inv.id, a.id],
          );
          await c.query(
            "INSERT INTO buffet.su_kien_hoa_don(hoa_don_id,phien_ban_chot_bill,loai_su_kien,chi_tiet_json,nhan_vien_id) VALUES($1,$2,'paid_in_full','{}',$3)",
            [inv.id, inv.checkout_revision, a.id],
          );
        }

        return {
          payment,
          paidInFull: split.applied === remaining && !b.deferPaid,
          remainingVnd: String(remaining - split.applied),
        };
      }),
    );
    if (result.paidInFull) clearVisitChat(visitId!);
    return result;
  });
}

/** Xác nhận đã thu đủ tiền. (thao tác 'confirmPayment') */
export async function confirm(x: Context): Promise<any> {
  const { db, body: b } = x,
    f = db.finance;
  const visitId = await billVisitId(x);
  return db.operations.transaction(async (oc) => {
    await lockVisit(oc, visitId!, false);
    const result = await f.transaction((c) =>
      receipt(c, x, 'confirmPayment', async () => {
        return confirmPaidInFull(c, oc, x, visitId, b.expectedCheckoutRevision);
      }),
    );
    clearVisitChat(visitId!);
    return result;
  });
}

/** Sửa khoản thu ghi nhầm. (thao tác 'correctPayment') */
export async function correct(x: Context): Promise<any> {
  const { db, params: p, body: b, actor: a } = x,
    f = db.finance;
  const visitId = await billVisitId(x);
  return db.operations.transaction(async (oc) => {
    await lockVisit(oc, visitId!, false);
    const result = await f.transaction((c) =>
      receipt(c, x, 'correctPayment', async () => {
        const original = await one(
          c,
          'SELECT * FROM buffet.khoan_thanh_toan WHERE ma_id=$1 FOR UPDATE',
          [p.paymentId],
        );
        check(original, 'Không thấy khoản thu', 404);
        const current = (await one(
          c,
          'SELECT * FROM buffet.khoan_thanh_toan_hieu_luc WHERE ma_id=$1',
          [p.paymentId],
        ))!;
        const received = money(b.receivedAmount),
          applied = money(current.applied_amount_vnd);
        check(received >= applied, 'Số thực nhận không được thấp hơn số đã áp dụng bill');
        check(received !== money(current.received_amount_vnd), 'Số tiền không thay đổi');
        const prior = await one(
          c,
          'SELECT lan_hieu_chinh FROM buffet.hieu_chinh_khoan_thanh_toan WHERE khoan_thanh_toan_id=$1 ORDER BY lan_hieu_chinh DESC LIMIT 1',
          [p.paymentId],
        );
        if (b.expectedCorrectionNo !== undefined)
          check(
            (prior?.correction_no ?? 0) === b.expectedCorrectionNo,
            'Lần hiệu chỉnh đã thay đổi',
          );
        const refunded = await one(
          c,
          "SELECT COALESCE(sum(so_tien_vnd),0) AS n FROM buffet.khoan_hoan_tien WHERE khoan_thanh_toan_id=$1 AND loai_hoan_tien='excess_change'",
          [p.paymentId],
        );
        if (current.method === 'bank_transfer')
          check(
            received - applied >= money(refunded!.n),
            'Số sửa không đủ bao phủ khoản đã hoàn thừa',
          );
        const correction = await one(
          c,
          `INSERT INTO buffet.hieu_chinh_khoan_thanh_toan(khoan_thanh_toan_id,hoa_don_id,phuong_thuc,lan_hieu_chinh,tien_nhan_truoc_vnd,tien_nhan_sau_vnd,tien_thua_truoc_vnd,tien_thua_sau_vnd,tien_ap_dung_truoc_vnd,tien_ap_dung_sau_vnd,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10,$11) RETURNING *`,
          [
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
          ],
        );
        if (b.evidence) {
          await evidence(c, b.evidence, 'payment_id', original.id, a.id);
          for (const file of b.evidenceList ?? [])
            await evidence(c, file, 'payment_id', original.id, a.id);
        }

        return correction;
      }),
    );
    return result;
  });
}

/** Ghi hoàn tiền. (thao tác 'refund') */
export async function refund(x: Context): Promise<any> {
  const { db, params: p, body: b, actor: a } = x,
    f = db.finance;
  const visitId = await billVisitId(x);
  return db.operations.transaction(async (oc) => {
    await lockVisit(oc, visitId!, false);
    const result = await f.transaction((c) =>
      receipt(c, x, 'refund', async () => {
        await c.query('SELECT ma_id FROM buffet.khoan_thanh_toan WHERE ma_id=$1 FOR UPDATE', [
          p.paymentId,
        ]);
        const pay = await one(c, 'SELECT * FROM buffet.khoan_thanh_toan_hieu_luc WHERE ma_id=$1', [
          p.paymentId,
        ]);
        check(pay, 'Không thấy khoản thu', 404);
        const inv = await one(c, 'SELECT * FROM buffet.hoa_don WHERE ma_id=$1 FOR UPDATE', [
          pay.invoice_id,
        ]);
        check(inv?.status === 'paid', 'Chỉ hoàn khi bill đã thu đủ');
        const sums = (
          await c.query(
            'SELECT loai_hoan_tien,sum(so_tien_vnd) AS n FROM buffet.khoan_hoan_tien WHERE khoan_thanh_toan_id=$1 GROUP BY loai_hoan_tien',
            [pay.id],
          )
        ).rows;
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
        const refund = (await one(
          c,
          `INSERT INTO buffet.khoan_hoan_tien(khoan_thanh_toan_id,hoa_don_id,phuong_thuc,loai_hoan_tien,so_tien_vnd,ly_do,tai_khoan_nhan_tien_id,ma_giao_dich_ngan_hang,thuc_hoan_luc,nguoi_hoan_id,nguon_ghi_nhan,ma_doi_chieu_giay) VALUES($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($10::timestamptz,clock_timestamp()),$9,CASE WHEN $11::text IS NULL THEN 'live' ELSE 'paper' END,$11) RETURNING *`,
          [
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
          ],
        ))!;
        if (pay.method === 'bank_transfer') {
          await evidence(c, b.evidence, 'refund_id', refund.id, a.id);
          for (const image of b.evidenceList ?? [])
            await evidence(c, image, 'refund_id', refund.id, a.id);
        }

        return refund;
      }),
    );
    return result;
  });
}

/** NV36 · Ghi khoản thu (tiền mặt / chuyển khoản). */
export async function recordFromStaff(x: UIContext): Promise<any> {
  const { body: b } = x;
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
  const recorded = await runFinance(x, 'recordPayment', {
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
  return recorded.paidInFull ? closeVisitIfPaid(x, recorded) : { ...recorded, visitClosed: false };
}

/** NV37 · Xác nhận thu đủ. */
export async function confirmFromStaff(x: UIContext): Promise<any> {
  const { body: b } = x;
  return closeVisitIfPaid(
    x,
    await runFinance(
      x,
      'confirmPayment',
      obj({ expectedCheckoutRevision: z.number().int().positive() }).parse(b),
    ),
  );
}

/** NV38 · Sửa khoản thu. */
export async function correctFromStaff(x: UIContext): Promise<any> {
  const { body: b, params: p, db } = x;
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
  return runFinance(x, 'correctPayment', {
    receivedAmount: data.receivedAmountAfterVnd,
    reason: data.reason,
    expectedCorrectionNo: data.expectedCorrectionNo,
    evidence: data.evidence,
    evidenceList: data.evidenceList,
  });
}

/** NV39 · Hoàn tiền. */
export async function refundFromStaff(x: UIContext): Promise<any> {
  const { body: b, params: p, db } = x;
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
  return runFinance(x, 'refund', {
    kind: data.kind === 'overpayment' ? 'excess_change' : data.kind,
    amount: data.amountVnd,
    reason: data.reason,
    bankReference: data.bankTransactionReference,
    evidence: data.evidence,
    evidenceList: data.evidenceList,
    actualRefundedAt: data.actualRefundedAt,
  });
}
