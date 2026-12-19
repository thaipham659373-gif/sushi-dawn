// =============================================================================
// MODEL · Bill: tạm tính, chốt, hủy chốt, phiếu giấy.
// Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View.
// Khóa: mọi thao tác ảnh hưởng gọi món / bill đều khóa dòng lượt ở CSDL operations trước.
// All mutations affecting ordering/billing acquire the operations visit row first.
// Finance commits while that lock is held; this is NOT a distributed transaction.
// =============================================================================
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { check } from '../utils/errors.js';
import { money, priceBill } from '../utils/money.js';
import { vietQr } from '../utils/vietqr.js';
import { obj, text, uid } from '../validators/ui.js';
import type { Connection, Databases } from './db.js';
import { one } from './db.js';
import { readEvidence } from './file-storage.model.js';
import type { Context, UIContext } from './shared/context.js';
import {
  billVisitId,
  invoiceRevision,
  lockVisit,
  ownVisit,
  page,
  pagination,
  receipt,
} from './shared/context.js';

import { unsettled } from './order.model.js';
import { finance, runFinance } from './shared/run.js';

/** Tên + SĐT in trên bill (1 SĐT thì in tên, nhiều SĐT chỉ in số người). */
export async function guestInfo(c: Connection, visitId: string, deviceId?: string) {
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

/** Thông tin khách đã in trên bill ở phiên bản chốt cũ. */
export async function printedGuestInfo(c: Connection, invoiceId: string, revision: number) {
  const job = await one(
    c,
    "SELECT noi_dung_in_chup_luc_tao_json AS guest_print_payload FROM buffet.hang_doi_chuyen_in WHERE hoa_don_id=$1 AND phien_ban_hoa_don=$2 AND loai_tai_lieu='payment_bill' ORDER BY tao_luc LIMIT 1",
    [invoiceId, revision],
  );
  return job?.guest_print_payload?.guestInfo;
}

/** Bill của lượt: tạm tính khi chưa chốt; sau khi chốt có các khoản đã thu và số còn thiếu. */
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

/** Nội dung phiếu giấy (tạm tính / thu bù / bill) đúng phiên bản chốt. */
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

/** Bill của lượt (API cũ). (thao tác 'bill') */
export async function billOfVisit(x: Context): Promise<any> {
  const { params: p } = x;
  ownVisit(x);
  return billView(x, p.visitId!);
}

/** Danh sách bill (API cũ). (thao tác 'invoices') */
export async function list(x: Context): Promise<any> {
  const { db } = x,
    f = db.finance;
  return (
    await f.query(
      'SELECT ma_id,luot_buffet_id,ma_hoa_don,trang_thai,tong_tien_phai_thu_vnd,thu_du_luc FROM buffet.hoa_don ORDER BY tao_luc DESC LIMIT $1 OFFSET $2',
      [x.query.limit, x.query.offset],
    )
  ).rows;
}

/** Chứng từ của bill. (thao tác 'attachments') */
export async function attachments(x: Context): Promise<any> {
  const { db, params: p } = x,
    f = db.finance;
  return (
    await f.query(
      `SELECT a.ma_id,a.khoan_thanh_toan_id,a.khoan_hoan_tien_id,a.loai_tap_tin,a.kich_thuoc_byte,a.tai_len_luc FROM buffet.tep_chung_tu a LEFT JOIN buffet.khoan_thanh_toan p ON p.ma_id=a.khoan_thanh_toan_id LEFT JOIN buffet.khoan_hoan_tien r ON r.ma_id=a.khoan_hoan_tien_id WHERE COALESCE(p.hoa_don_id,r.hoa_don_id)=$1 ORDER BY a.tai_len_luc LIMIT $2 OFFSET $3`,
      [p.invoiceId, x.query.limit, x.query.offset],
    )
  ).rows;
}

/** Chốt bill, khóa thay đổi lượt. (thao tác 'checkout') */
export async function checkout(x: Context): Promise<any> {
  const { db, body: b, actor: a } = x,
    f = db.finance;
  const visitId = await billVisitId(x);
  return db.operations.transaction(async (oc) => {
    const v = await lockVisit(oc, visitId!, false);
    const result = await f.transaction((c) =>
      receipt(c, x, 'checkout', async () => {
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
      }),
    );
    return result;
  });
}

/** Hủy chốt bill khi chưa nhận tiền. (thao tác 'cancelCheckout') */
export async function cancelCheckout(x: Context): Promise<any> {
  const { db, params: p, body: b, actor: a } = x,
    f = db.finance;
  const visitId = await billVisitId(x);
  return db.operations.transaction(async (oc) => {
    await lockVisit(oc, visitId!, false);
    const result = await f.transaction((c) =>
      receipt(c, x, 'cancelCheckout', async () => {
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
          !(await one(c, 'SELECT ma_id FROM buffet.khoan_thanh_toan WHERE hoa_don_id=$1 LIMIT 1', [
            inv.id,
          ])),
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
      }),
    );
    return result;
  });
}

/** In phiếu tạm tính / thu bù. (thao tác 'provisional') */
export async function printProvisional(x: Context): Promise<any> {
  const { db, params: p, body: b, actor: a } = x,
    f = db.finance;
  const visitId = await billVisitId(x);
  return db.operations.transaction(async (oc) => {
    await lockVisit(oc, visitId!, false);
    const result = await f.transaction((c) =>
      receipt(c, x, 'provisional', async () => {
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
        check(inv.status === 'checkout', 'Trạng thái không phù hợp loại phiếu');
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
          guestInfo: await guestInfo(oc, visitId!),
          bank: inv.bank_account_snapshot,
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
          qrImageUrl: vietQr(inv.bank_account_snapshot, remaining, inv.invoice_code),
        });
        check(
          !(await one(
            c,
            "SELECT ma_id FROM buffet.hang_doi_chuyen_in WHERE hoa_don_id=$1 AND phien_ban_hoa_don=$2 AND loai_tai_lieu=$3 AND noi_dung_in_chup_luc_tao_json->>'remainingVnd'=$4",
            [inv.id, inv.checkout_revision, 'payment_provisional', snapshot.remainingVnd],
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
            'payment_provisional',
            JSON.stringify(snapshot),
            a.id,
          ],
        );
      }),
    );
    return result;
  });
}

/** In bill đã thu. (thao tác 'paidBill') */
export async function printPaidBill(x: Context): Promise<any> {
  const { db, params: p, body: b, actor: a } = x,
    f = db.finance;
  const visitId = await billVisitId(x);
  return db.operations.transaction(async (oc) => {
    await lockVisit(oc, visitId!, false);
    const result = await f.transaction((c) =>
      receipt(c, x, 'paidBill', async () => {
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
        check(inv.status === 'paid', 'Trạng thái không phù hợp loại phiếu');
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
            (await printedGuestInfo(c, inv.id, inv.checkout_revision)) ??
            (await guestInfo(oc, visitId!)),
          bank: undefined,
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
        Object.assign(snapshot, {
          qrImageUrl: null,
        });
        check(
          !(await one(
            c,
            "SELECT ma_id FROM buffet.hang_doi_chuyen_in WHERE hoa_don_id=$1 AND phien_ban_hoa_don=$2 AND loai_tai_lieu=$3 AND noi_dung_in_chup_luc_tao_json->>'remainingVnd'=$4",
            [inv.id, inv.checkout_revision, 'payment_bill', snapshot.remainingVnd],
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
            'payment_bill',
            JSON.stringify(snapshot),
            a.id,
          ],
        );
      }),
    );
    return result;
  });
}

/** QL07 · Tra cứu bill. */
export async function listForManager(x: UIContext): Promise<any> {
  const { db } = x,
    pg = pagination(x);
  check(
    !x.query.fromBusinessDate ||
      !x.query.toBusinessDate ||
      x.query.fromBusinessDate <= x.query.toBusinessDate,
    'Khoảng ngày không hợp lệ',
    400,
  );
  return page(
    x,
    (
      await db.finance.query(
        'SELECT ma_id,luot_buffet_id,ma_hoa_don,trang_thai,tong_tien_phai_thu_vnd,thu_du_luc,tao_luc FROM buffet.hoa_don WHERE ($1::text IS NULL OR trang_thai=$1) AND ($2::text IS NULL OR ma_hoa_don ILIKE $2) AND ($5::timestamptz IS NULL OR COALESCE(thu_du_luc,chot_bill_luc,tao_luc)>=$5) AND ($6::timestamptz IS NULL OR COALESCE(thu_du_luc,chot_bill_luc,tao_luc)<$6) ORDER BY tao_luc DESC,ma_id LIMIT $3 OFFSET $4',
        [
          x.query.status ?? null,
          x.query.invoiceCode ? '%' + x.query.invoiceCode + '%' : null,
          pg.limit + 1,
          pg.offset,
          x.query.fromBusinessDate ? x.query.fromBusinessDate + 'T09:00:00+07:00' : null,
          x.query.toBusinessDate
            ? new Date(
                new Date(x.query.toBusinessDate + 'T09:00:00+07:00').getTime() + 86400000,
              ).toISOString()
            : null,
        ],
      )
    ).rows,
  );
}

/** QL08 · Chi tiết bill, giao dịch, hoàn tiền. */
export async function detailForManager(x: UIContext): Promise<any> {
  const { db, params: p } = x;
  const inv = await one(db.finance, 'SELECT luot_buffet_id FROM buffet.hoa_don WHERE ma_id=$1', [
    p.invoiceId,
  ]);
  check(inv, 'Không thấy bill', 404);
  return {
    bill: await billView(x, inv.visit_id),
    refunds: (
      await db.finance.query(
        'SELECT * FROM buffet.khoan_hoan_tien WHERE hoa_don_id=$1 ORDER BY ghi_nhan_luc',
        [p.invoiceId],
      )
    ).rows,
    corrections: (
      await db.finance.query(
        'SELECT * FROM buffet.hieu_chinh_khoan_thanh_toan WHERE hoa_don_id=$1 ORDER BY ghi_nhan_luc',
        [p.invoiceId],
      )
    ).rows,
    attachments: await finance('attachments', { ...x, query: { limit: 100, offset: 0 } }),
  };
}

/** KH08 · Hóa đơn tạm tính / đã chốt của bàn. */
export async function billForGuest(x: UIContext): Promise<any> {
  const { db } = x;
  const bill = await runFinance(x, 'bill', {}, { visitId: x.actor.visitId });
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
        (sum: bigint, p: any) => sum + BigInt(p.received_amount_vnd) - BigInt(p.applied_amount_vnd),
        0n,
      ) -
    refunds
      .filter((r: any) => r.refund_kind === 'excess_change')
      .reduce((sum: bigint, r: any) => sum + BigInt(r.amount_vnd), 0n);
  return { ...bill, refunds, overpaymentPendingVnd: String(excess > 0n ? excess : 0n) };
}

/** NV31 · Bill, giao dịch và số còn thiếu. */
export async function billForStaff(x: UIContext): Promise<any> {
  const { params: p, db } = x;
  const bill = await runFinance(x, 'bill');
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

/** NV32 · Chốt bill. */
export async function checkoutFromStaff(x: UIContext): Promise<any> {
  const { body: b } = x;
  return runFinance(x, 'checkout', obj({}).parse(b));
}

/** NV33 · Hủy chốt bill. */
export async function cancelCheckoutFromStaff(x: UIContext): Promise<any> {
  const { body: b } = x;
  return runFinance(
    x,
    'cancelCheckout',
    obj({ reason: text, expectedCheckoutRevision: z.number().int().positive() }).parse(b),
  );
}

/** NV34 · Xem trước phiếu giấy. */
export async function paperPreviewForStaff(x: UIContext): Promise<any> {
  const { body: b, params: p, db } = x;
  return paperPreview(x);
}

/** NV35 · In phiếu tạm tính / bill. */
export async function printPaper(x: UIContext): Promise<any> {
  const { body: b, params: p, db } = x;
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
  return runFinance(x, 'provisional', {
    printerId: printer,
    expectedCheckoutRevision: data.expectedCheckoutRevision,
  });
}

/** NV40 / QL10 · Đọc ảnh chứng từ riêng tư (loại tệp + nội dung). */
export async function attachmentFile(db: Databases, attachmentId: string | undefined) {
  const item = await one(db.finance, 'SELECT * FROM buffet.tep_chung_tu WHERE ma_id=$1', [
    attachmentId,
  ]);
  check(item, 'Không thấy chứng từ', 404);
  return {
    mediaType: item.media_type as string,
    bytes: await readEvidence(item.private_storage_key),
  };
}
