import { clearVisitChat } from './visit-chat.js';
import { vietQr } from '../utils/vietqr.js';
import { randomUUID } from 'node:crypto';
import type { Connection } from '../repositories/database.js';
import type { Context } from './context.js';
import { receipt, lockVisit } from './context.js';
import { one } from '../repositories/database.js';
import { check } from '../utils/errors.js';
import { priceBill, money, paymentSplit } from '../utils/money.js';
import { unsettled } from './operations.js';
import { ownVisit } from '../middlewares/auth.js';
import { evidence } from './storage.js';
async function guestInfo(c: Connection, visitId: string, deviceId?: string) {
  const guests = (
    await c.query(
      `SELECT DISTINCT ON (so_dien_thoai) ten_khach,so_dien_thoai,ma_id
    FROM buffet.phien_thiet_bi WHERE luot_buffet_id=$1 AND thu_hoi_luc IS NULL
      AND ten_khach IS NOT NULL AND so_dien_thoai IS NOT NULL
    ORDER BY so_dien_thoai, (ma_id=$2::uuid) DESC NULLS LAST, tham_gia_luc DESC, ma_id`,
      [visitId, deviceId ?? null],
    )
  ).rows;
  if (guests.length !== 1 || (deviceId && guests[0]!.id !== deviceId))
    return { count: guests.length };
  return { name: guests[0]!.guest_name, phoneNumber: guests[0]!.phone_number };
}

async function printedGuestInfo(c: Connection, invoiceId: string, revision: number) {
  const job = await one(
    c,
    "SELECT noi_dung_in_chup_luc_tao_json AS guest_print_payload FROM buffet.hang_doi_chuyen_in WHERE hoa_don_id=$1 AND phien_ban_hoa_don=$2 AND loai_tai_lieu='payment_bill' ORDER BY tao_luc LIMIT 1",
    [invoiceId, revision],
  );
  return job?.guest_print_payload?.guestInfo;
}

export async function billView(x: Context, visitId: string) {
  const inv = await one(x.db.finance, 'SELECT * FROM buffet.hoa_don WHERE luot_buffet_id=$1', [
    visitId,
  ]);
  if (!inv || inv.status === 'draft') {
    const v = await one(x.db.operations, 'SELECT * FROM buffet.luot_buffet WHERE ma_id=$1', [
      visitId,
    ]);
    check(v, 'Không thấy lượt', 404);
    const tickets = (
      await x.db.operations.query('SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1', [
        visitId,
      ])
    ).rows;
    const charges = (
      await x.db.operations.query(
        `SELECT ch.*,COALESCE((SELECT so_tien_sau_vnd FROM buffet.hieu_chinh_phi_ve cc WHERE cc.phi_thoi_gian_ve_id=ch.ma_id ORDER BY lan_hieu_chinh DESC LIMIT 1),ch.so_tien_vnd) AS effective_amount_vnd FROM buffet.phi_thoi_gian_ve ch WHERE luot_buffet_id=$1`,
        [visitId],
      )
    ).rows;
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
    await x.db.finance.query(
      'SELECT loai_khoan_tinh,mo_ta,so_luong,so_tien_vnd FROM buffet.chi_tiet_hoa_don WHERE hoa_don_id=$1 AND phien_ban_chot_bill=$2 ORDER BY tao_luc,ma_id',
      [inv.id, inv.checkout_revision],
    )
  ).rows;
  const payments = (
    await x.db.finance.query(
      'SELECT ma_id,phuong_thuc,so_tien_thuc_nhan_vnd,tien_thua_vnd,so_tien_ap_dung_vnd,thuc_nhan_luc FROM buffet.khoan_thanh_toan_hieu_luc WHERE hoa_don_id=$1 ORDER BY thuc_nhan_luc',
      [inv.id],
    )
  ).rows;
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
    return (
      await f.query(
        'SELECT * FROM buffet.tai_khoan_nhan_tien WHERE dang_hoat_dong ORDER BY tao_luc LIMIT $1 OFFSET $2',
        [x.query.limit, x.query.offset],
      )
    ).rows;
  if (op === 'invoices')
    return (
      await f.query(
        'SELECT ma_id,luot_buffet_id,ma_hoa_don,trang_thai,tong_tien_phai_thu_vnd,thu_du_luc FROM buffet.hoa_don ORDER BY tao_luc DESC LIMIT $1 OFFSET $2',
        [x.query.limit, x.query.offset],
      )
    ).rows;
  if (op === 'attachments')
    return (
      await f.query(
        `SELECT a.ma_id,a.khoan_thanh_toan_id,a.khoan_hoan_tien_id,a.loai_tap_tin,a.kich_thuoc_byte,a.tai_len_luc FROM buffet.tep_chung_tu a LEFT JOIN buffet.khoan_thanh_toan p ON p.ma_id=a.khoan_thanh_toan_id LEFT JOIN buffet.khoan_hoan_tien r ON r.ma_id=a.khoan_hoan_tien_id WHERE COALESCE(p.hoa_don_id,r.hoa_don_id)=$1 ORDER BY a.tai_len_luc LIMIT $2 OFFSET $3`,
        [p.invoiceId, x.query.limit, x.query.offset],
      )
    ).rows;
  if (op === 'createBank')
    return f.transaction((c) =>
      receipt(c, x, op, () =>
        one(
          c,
          'INSERT INTO buffet.tai_khoan_nhan_tien(ten_ngan_hang,so_tai_khoan,chu_tai_khoan) VALUES($1,$2,$3) RETURNING *',
          [b.bankName, b.accountNumber, b.accountHolder],
        ),
      ),
    );
  let visitId = p.visitId;
  if (p.invoiceId)
    visitId = (
      await one(f, 'SELECT luot_buffet_id FROM buffet.hoa_don WHERE ma_id=$1', [p.invoiceId])
    )?.visit_id;
  if (p.paymentId)
    visitId = (
      await one(
        f,
        'SELECT i.luot_buffet_id FROM buffet.khoan_thanh_toan p JOIN buffet.hoa_don i ON i.ma_id=p.hoa_don_id WHERE p.ma_id=$1',
        [p.paymentId],
      )
    )?.visit_id;
  check(visitId, 'Không thấy bill/lượt', 404);
  // All mutations affecting ordering/billing acquire the operations visit row first.
  // Finance commits while that lock is held; this is NOT a distributed transaction.
  return db.operations.transaction(async (oc) => {
    const v = await lockVisit(oc, visitId!, false);
    const result = await f.transaction((c) =>
      receipt(c, x, op, async () => {
        const confirmPayment = async (expectedCheckoutRevision: number) => {
          const inv = await one(c, 'SELECT * FROM buffet.hoa_don WHERE ma_id=$1 FOR UPDATE', [
            p.invoiceId,
          ]);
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
        };
        if (op === 'checkout') {
          check(v.status === 'open', 'Lượt đã đóng');
          check((await unsettled(oc, visitId!)) === 0, 'Còn đơn hoặc phần món chưa xử lý');
          const current = await one(
            c,
            'SELECT * FROM buffet.hoa_don WHERE luot_buffet_id=$1 FOR UPDATE',
            [visitId],
          );
          check(!current || current.status === 'draft', 'Bill đã chốt');
          const bank =
            b.method === 'bank_transfer'
              ? await one(
                  c,
                  'SELECT * FROM buffet.tai_khoan_nhan_tien WHERE ma_id=$1 AND dang_hoat_dong FOR SHARE',
                  [b.bankAccountId ?? null],
                )
              : b.method === undefined
                ? await one(
                    c,
                    'SELECT * FROM buffet.tai_khoan_nhan_tien WHERE dang_hoat_dong ORDER BY tao_luc DESC,ma_id LIMIT 1 FOR SHARE',
                  )
                : null;
          if (b.method === 'bank_transfer')
            check(bank, 'Receiving bank account is unavailable', 409, 'BANK_ACCOUNT_REQUIRED');
          const tickets = (
            await oc.query('SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1', [visitId])
          ).rows;
          const charges = (
            await oc.query(
              `SELECT ch.*,COALESCE((SELECT so_tien_sau_vnd FROM buffet.hieu_chinh_phi_ve cc WHERE cc.phi_thoi_gian_ve_id=ch.ma_id ORDER BY lan_hieu_chinh DESC LIMIT 1),ch.so_tien_vnd) AS effective_amount_vnd FROM buffet.phi_thoi_gian_ve ch WHERE luot_buffet_id=$1`,
              [visitId],
            )
          ).rows;
          const pricing = priceBill(tickets, charges, v.holiday_eligible_at_open);
          check(pricing.items.length, 'Lượt không có vé hợp lệ');
          let inv = current;
          if (!inv)
            inv = await one(
              c,
              'INSERT INTO buffet.hoa_don(luot_buffet_id,ma_hoa_don) VALUES($1,$2) RETURNING *',
              [visitId, 'SD' + randomUUID().replaceAll('-', '').toUpperCase()],
            );
          const rev = inv!.checkout_revision + 1,
            zero = money(pricing.total) === 0n;
          inv = await one(
            c,
            `UPDATE buffet.hoa_don SET trang_thai=$2,phien_ban_chot_bill=$3,tong_tien_phai_thu_vnd=$4,anh_chup_cach_tinh_gia_json=$5,phuong_thuc_thanh_toan=$6,chot_bill_luc=clock_timestamp(),nguoi_chot_bill_id=$7,tai_khoan_nhan_tien_id=$8,anh_chup_tai_khoan_nhan_json=$9,thu_du_luc=CASE WHEN $10 THEN clock_timestamp() END,nguoi_xac_nhan_thu_du_id=CASE WHEN $10 THEN $7::uuid END WHERE ma_id=$1 RETURNING *`,
            [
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
            ],
          );
          for (const i of pricing.items)
            await c.query(
              'INSERT INTO buffet.chi_tiet_hoa_don(hoa_don_id,luot_buffet_id,phien_ban_chot_bill,ve_khach_id,loai_khoan_tinh,mo_ta,so_tien_vnd,doi_tuong_nguon_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
              [
                inv!.id,
                visitId,
                rev,
                i.ticket_id,
                i.item_kind,
                i.description,
                i.amount_vnd,
                i.source_id,
              ],
            );
          await c.query(
            "INSERT INTO buffet.su_kien_hoa_don(hoa_don_id,phien_ban_chot_bill,loai_su_kien,chi_tiet_json,nhan_vien_id) VALUES($1,$2,'checkout',$3,$4)",
            [inv!.id, rev, JSON.stringify({ total: pricing.total }), a.id],
          );
          return inv;
        }
        if (op === 'cancelCheckout') {
          const inv = await one(c, 'SELECT * FROM buffet.hoa_don WHERE ma_id=$1 FOR UPDATE', [
            p.invoiceId,
          ]);
          check(inv?.status === 'checkout', 'Bill không đang chốt');
          if (b.expectedCheckoutRevision !== undefined)
            check(
              inv.checkout_revision === b.expectedCheckoutRevision,
              'Phiên bản bill đã thay đổi',
              409,
              'STALE_INVOICE_REVISION',
            );
          check(
            !(await one(
              c,
              'SELECT ma_id FROM buffet.khoan_thanh_toan WHERE hoa_don_id=$1 LIMIT 1',
              [inv.id],
            )),
            'Đã nhận tiền, không được hủy chốt',
          );
          await c.query(
            "UPDATE buffet.hoa_don SET trang_thai='draft',chot_bill_luc=NULL,nguoi_chot_bill_id=NULL,phuong_thuc_thanh_toan=NULL,tai_khoan_nhan_tien_id=NULL,anh_chup_tai_khoan_nhan_json=NULL WHERE ma_id=$1",
            [inv.id],
          );
          await c.query(
            "INSERT INTO buffet.su_kien_hoa_don(hoa_don_id,phien_ban_chot_bill,loai_su_kien,chi_tiet_json,nhan_vien_id) VALUES($1,$2,'checkout_cancelled',$3,$4)",
            [inv.id, inv.checkout_revision, JSON.stringify({ reason: b.reason }), a.id],
          );
          return { id: inv.id, status: 'draft' };
        }
        if (op === 'recordPayment') {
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
              ...(await confirmPayment(inv.checkout_revision)),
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
        }
        if (op === 'confirmPayment') return confirmPayment(b.expectedCheckoutRevision);
        if (op === 'correctPayment') {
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
        }
        if (op === 'refund') {
          await c.query('SELECT ma_id FROM buffet.khoan_thanh_toan WHERE ma_id=$1 FOR UPDATE', [
            p.paymentId,
          ]);
          const pay = await one(
            c,
            'SELECT * FROM buffet.khoan_thanh_toan_hieu_luc WHERE ma_id=$1',
            [p.paymentId],
          );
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
        }
        if (op === 'provisional' || op === 'paidBill') {
          const inv = await one(c, 'SELECT * FROM buffet.hoa_don WHERE ma_id=$1 FOR UPDATE', [
            p.invoiceId,
          ]);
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
          check(
            await one(oc, 'SELECT ma_id FROM buffet.may_in WHERE ma_id=$1 AND dang_hoat_dong', [
              b.printerId,
            ]),
            'Máy in không hoạt động',
          );
          const sum = await one(
            c,
            'SELECT COALESCE(sum(so_tien_ap_dung_vnd),0) AS n FROM buffet.khoan_thanh_toan WHERE hoa_don_id=$1',
            [inv.id],
          );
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
            items: (
              await c.query(
                'SELECT mo_ta,so_tien_vnd FROM buffet.chi_tiet_hoa_don WHERE hoa_don_id=$1 AND phien_ban_chot_bill=$2',
                [inv.id, inv.checkout_revision],
              )
            ).rows,
            payments: (
              await c.query(
                'SELECT phuong_thuc,so_tien_thuc_nhan_vnd,tien_thua_vnd,so_tien_ap_dung_vnd FROM buffet.khoan_thanh_toan WHERE hoa_don_id=$1',
                [inv.id],
              )
            ).rows,
          };
          const remaining = snapshot.remainingVnd;
          Object.assign(snapshot, {
            qrImageUrl:
              op === 'provisional'
                ? vietQr(inv.bank_account_snapshot, remaining, inv.invoice_code)
                : null,
          });
          check(
            !(await one(
              c,
              "SELECT ma_id FROM buffet.hang_doi_chuyen_in WHERE hoa_don_id=$1 AND phien_ban_hoa_don=$2 AND loai_tai_lieu=$3 AND noi_dung_in_chup_luc_tao_json->>'remainingVnd'=$4",
              [
                inv.id,
                inv.checkout_revision,
                op === 'provisional' ? 'payment_provisional' : 'payment_bill',
                snapshot.remainingVnd,
              ],
            )),
            'Phiếu đã được yêu cầu; in lại phải dùng endpoint reprint và ghi lý do',
          );
          // Outbox commits with finance; dispatcher can retry delivery to operations safely.
          return one(
            c,
            'INSERT INTO buffet.hang_doi_chuyen_in(hoa_don_id,phien_ban_hoa_don,may_in_id,loai_tai_lieu,noi_dung_in_chup_luc_tao_json,nguoi_yeu_cau_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING ma_id,trang_thai',
            [
              inv.id,
              inv.checkout_revision,
              b.printerId,
              op === 'provisional' ? 'payment_provisional' : 'payment_bill',
              JSON.stringify(snapshot),
              a.id,
            ],
          );
        }
        throw new Error(`Unknown finance operation ${op}`);
      }),
    );
    if (op === 'confirmPayment' || (op === 'recordPayment' && result.paidInFull))
      clearVisitChat(visitId!);
    return result;
  });
}
