import { menuImageUrl } from './ui-common.js';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { obj, uid, text, amount } from '../validators/ui.js';
import type { UIContext } from './ui-common.js';
import { etag, match, page, pagination } from './ui-common.js';
import { management } from './management.js';
import { one } from '../repositories/database.js';
import { receipt } from './context.js';
import { check } from '../utils/errors.js';
import { schemas } from '../validators/schemas.js';
import { billView, finance } from './finance.js';
import { reports } from './reports.js';
export async function policyDetail(x: UIContext, id: string) {
  const p = await one(x.db.management, 'SELECT * FROM buffet.phien_ban_chinh_sach WHERE ma_id=$1', [
    id,
  ]);
  check(p, 'Không thấy chính sách', 404);
  p.rates = (
    await x.db.management.query(
      'SELECT * FROM buffet.muc_gia_chinh_sach WHERE phien_ban_chinh_sach_id=$1 ORDER BY loai_muc_gia,thoi_luong_phut,nhom_tuoi',
      [id],
    )
  ).rows;
  p.promotions = (
    await x.db.management.query(
      'SELECT * FROM buffet.khuyen_mai_chinh_sach WHERE phien_ban_chinh_sach_id=$1 ORDER BY khuyen_mai_bat_dau_luc',
      [id],
    )
  ).rows;
  return p;
}
export async function uiManagement(id: string, x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    m = db.management,
    pg = pagination(x);
  const run = (op: string, body: any = b, params: any = p) =>
    management(op, {
      ...x,
      body,
      params,
      query: { ...x.query, limit: pg.limit + 1, offset: pg.offset },
    });
  if (id === 'CC01') {
    const policy = await one(
      m,
      "SELECT * FROM buffet.phien_ban_chinh_sach WHERE trang_thai='published' AND hieu_luc_tu_luc<=now() ORDER BY hieu_luc_tu_luc DESC LIMIT 1",
    );
    return {
      restaurant: { name: 'Sushi Dawn', openingHours: '09:00–22:00' },
      packages: policy
        ? (
            await m.query(
              "SELECT loai_muc_gia,thoi_luong_phut,nhom_tuoi,so_tien_vnd FROM buffet.muc_gia_chinh_sach WHERE phien_ban_chinh_sach_id=$1 AND loai_muc_gia='package' ORDER BY thoi_luong_phut,nhom_tuoi",
              [policy.id],
            )
          ).rows
        : [],
      promotionTerms: policy
        ? (
            await m.query(
              'SELECT ten,khuyen_mai_bat_dau_luc,khuyen_mai_ket_thuc_luc,so_nguoi_toi_thieu,so_ve_mien FROM buffet.khuyen_mai_chinh_sach WHERE phien_ban_chinh_sach_id=$1',
              [policy.id],
            )
          ).rows
        : [],
    };
  }
  if (['KH03', 'NV22', 'QL14'].includes(id)) {
    const guest = id === 'KH03';
    const rows = (
      await m.query(
        `SELECT d.*,g.ten AS group_name FROM buffet.mon_an d JOIN buffet.nhom_mon g ON g.ma_id=d.nhom_mon_id WHERE ($1::boolean=false OR (d.dang_hoat_dong AND g.dang_hoat_dong)) AND ($2::text IS NULL OR d.ten ILIKE $2) AND ($3::uuid IS NULL OR d.nhom_mon_id=$3) AND ($4::boolean IS NULL OR d.dang_hoat_dong=$4) AND ($5::boolean IS NULL OR d.con_mon=$5) ORDER BY d.thu_tu_hien_thi,d.ten,d.ma_id LIMIT $6 OFFSET $7`,
        [
          guest,
          (x.query.search ?? x.query.q) ? '%' + (x.query.search ?? x.query.q) + '%' : null,
          x.query.groupId ?? null,
          x.query.active === undefined ? null : x.query.active === 'true',
          x.query.available === undefined ? null : x.query.available === 'true',
          pg.limit + 1,
          pg.offset,
        ],
      )
    ).rows;
    for (const r of rows) {
      delete r.updated_by;
      r.imageUrl = menuImageUrl(r.id, r.image_storage_key);
      delete r.image_storage_key;
    }
    return page(x, rows);
  }
  if (id === 'NV23')
    return run('availability', schemas.availability.parse({ available: b.available }));
  if (id === 'QL11')
    return page(
      x,
      (
        await m.query(
          'SELECT * FROM buffet.nhom_mon WHERE ($1::boolean IS NULL OR dang_hoat_dong=$1) AND ($2::text IS NULL OR ten ILIKE $2) ORDER BY thu_tu_hien_thi,ma_id LIMIT $3 OFFSET $4',
          [
            x.query.active === undefined ? null : x.query.active === 'true',
            x.query.search ? '%' + x.query.search + '%' : null,
            pg.limit + 1,
            pg.offset,
          ],
        )
      ).rows.map((r) => ({ ...r, etag: etag(r) })),
    );
  if (id === 'QL12') return run('createGroup', schemas.group.parse(b));
  if (id === 'QL13')
    return m.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
        const data = schemas.group.partial().parse(b);
        const old = await one(c, 'SELECT * FROM buffet.nhom_mon WHERE ma_id=$1 FOR UPDATE', [
          p.groupId,
        ]);
        check(old, 'Không thấy nhóm', 404);
        match(x, old);
        return one(
          c,
          'UPDATE buffet.nhom_mon SET ten=$2,thu_tu_hien_thi=$3,dang_hoat_dong=$4,cap_nhat_luc=clock_timestamp() WHERE ma_id=$1 RETURNING *',
          [
            p.groupId,
            data.name ?? old.name,
            data.sortOrder ?? old.sort_order,
            data.active ?? old.active,
          ],
        );
      }),
    );
  if (id === 'QL15') {
    check(b.portionUnit === undefined || b.portionUnit === 'phần', 'Đơn vị phải là phần', 422);
    const { portionUnit, ...rest } = b;
    return run('createDish', schemas.dish.parse(rest));
  }
  if (id === 'QL16') {
    const dish = await one(m, 'SELECT * FROM buffet.mon_an WHERE ma_id=$1', [p.dishId]);
    check(dish, 'Không thấy món', 404);
    const version = etag(dish);
    const { image_storage_key, ...visible } = dish;
    return {
      dish: {
        ...visible,
        imageUrl: menuImageUrl(dish.id, image_storage_key),
      },
      etag: version,
    };
  }
  if (id === 'QL17')
    return m.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
        check(b.portionUnit === undefined || b.portionUnit === 'phần', 'Đơn vị phải là phần', 422);
        const { portionUnit, ...rest } = b;
        const data = schemas.dish.omit({ imageStorageKey: true }).partial().parse(rest);
        const old = await one(c, 'SELECT * FROM buffet.mon_an WHERE ma_id=$1 FOR UPDATE', [
          p.dishId,
        ]);
        check(old, 'Không thấy món', 404);
        match(x, old);
        if (data.groupId)
          check(
            await one(c, 'SELECT ma_id FROM buffet.nhom_mon WHERE ma_id=$1 AND dang_hoat_dong', [
              data.groupId,
            ]),
            'Nhóm không hoạt động',
          );
        const r = await one(
          c,
          'UPDATE buffet.mon_an SET nhom_mon_id=$2,ten=$3,mo_ta=$4,quy_cach_phan=$5,thu_tu_hien_thi=$6,dang_hoat_dong=$7,phien_ban_noi_dung=phien_ban_noi_dung+1,nguoi_cap_nhat_id=$8,cap_nhat_luc=clock_timestamp() WHERE ma_id=$1 RETURNING *',
          [
            p.dishId,
            data.groupId ?? old.menu_group_id,
            data.name ?? old.name,
            data.description === undefined ? old.description : data.description,
            data.portionSpec ?? old.portion_spec,
            data.sortOrder ?? old.sort_order,
            data.active ?? old.active,
            x.actor.id,
          ],
        );
        return { dish: r, etag: etag(r) };
      }),
    );
  if (id === 'QL20')
    return page(
      x,
      (
        await m.query(
          'SELECT * FROM buffet.phien_ban_chinh_sach WHERE ($1::text IS NULL OR trang_thai=$1) ORDER BY hieu_luc_tu_luc DESC,ma_id LIMIT $2 OFFSET $3',
          [x.query.status ?? null, pg.limit + 1, pg.offset],
        )
      ).rows,
    );
  if (id === 'QL21') {
    const policy = await policyDetail(x, p.policyId!);
    return { policy, etag: etag(policy) };
  }
  if (id === 'QL22') {
    let data = { ...b };
    if (b.basePolicyId) {
      const old = await policyDetail(x, uid.parse(b.basePolicyId));
      data = {
        name: b.name ?? old.name,
        childUnderAge: b.childUnderAge ?? old.child_under_age,
        childPayPercent: b.childPayPercent ?? old.child_pay_percent,
        rates:
          b.rates ??
          old.rates.map((r: any) => ({
            kind: r.rate_kind,
            minutes: r.duration_minutes,
            age: r.age_category,
            amount: r.amount_vnd,
          })),
        promotions:
          b.promotions ??
          old.promotions.map((r: any) => ({
            name: r.name,
            startsAt: new Date(r.starts_at).toISOString(),
            endsAt: new Date(r.ends_at).toISOString(),
          })),
      };
    }
    delete data.basePolicyId;
    return run(
      'createPolicy',
      schemas.policy.parse({
        ...data,
        versionCode: data.versionCode ?? 'POL-' + randomUUID(),
        effectiveAt: data.effectiveAt ?? new Date().toISOString(),
      }),
    );
  }
  if (id === 'QL23')
    return m.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
        const old = await one(
          c,
          'SELECT * FROM buffet.phien_ban_chinh_sach WHERE ma_id=$1 FOR UPDATE',
          [p.policyId],
        );
        check(old?.status === 'draft', 'Chỉ sửa nháp');
        const full = await policyDetail(
          { ...x, db: { ...db, management: { ...m, query: c.query } } },
          p.policyId!,
        );
        match(x, full);
        const data = obj({
          name: text.optional(),
          childUnderAge: z.number().int().min(0).max(17).optional(),
          childPayPercent: z.number().int().min(0).max(100).optional(),
          rates: schemas.policy.shape.rates.optional(),
          promotions: schemas.policy.shape.promotions.optional(),
        }).parse(b);
        const rates =
          data.rates ??
          full.rates.map((r: any) => ({
            kind: r.rate_kind,
            minutes: r.duration_minutes,
            age: r.age_category,
            amount: r.amount_vnd,
          }));
        const tuples = new Set(rates.map((r: any) => r.kind + ':' + r.minutes + ':' + r.age));
        check(
          [
            'package:60:adult',
            'package:60:child',
            'package:90:adult',
            'package:90:child',
            'extension:30:adult',
            'extension:30:child',
            'extension:60:adult',
            'extension:60:child',
          ].every((k) => tuples.has(k)),
          'Cần đủ tám mức giá',
        );
        for (const r of rates.filter((r: any) => r.age === 'child')) {
          const adult = rates.find(
            (v: any) => v.kind === r.kind && v.minutes === r.minutes && v.age === 'adult',
          );
          check(
            adult &&
              BigInt(r.amount) * 100n ===
                BigInt(adult.amount) * BigInt(data.childPayPercent ?? old.child_pay_percent),
            'Tỷ lệ giá trẻ em sai',
          );
        }
        await c.query(
          'UPDATE buffet.phien_ban_chinh_sach SET ten=$2,tuoi_tre_em_duoi_muc=$3,phan_tram_gia_tre_em=$4 WHERE ma_id=$1',
          [
            p.policyId,
            data.name ?? old.name,
            data.childUnderAge ?? old.child_under_age,
            data.childPayPercent ?? old.child_pay_percent,
          ],
        );
        if (data.rates) {
          await c.query('DELETE FROM buffet.muc_gia_chinh_sach WHERE phien_ban_chinh_sach_id=$1', [
            p.policyId,
          ]);
          for (const r of rates)
            await c.query(
              'INSERT INTO buffet.muc_gia_chinh_sach(phien_ban_chinh_sach_id,loai_muc_gia,thoi_luong_phut,nhom_tuoi,so_tien_vnd) VALUES($1,$2,$3,$4,$5)',
              [p.policyId, r.kind, r.minutes, r.age, r.amount],
            );
        }
        if (data.promotions) {
          await c.query(
            'DELETE FROM buffet.khuyen_mai_chinh_sach WHERE phien_ban_chinh_sach_id=$1',
            [p.policyId],
          );
          for (const r of data.promotions)
            await c.query(
              'INSERT INTO buffet.khuyen_mai_chinh_sach(phien_ban_chinh_sach_id,ten,khuyen_mai_bat_dau_luc,khuyen_mai_ket_thuc_luc) VALUES($1,$2,$3,$4)',
              [p.policyId, r.name, r.startsAt, r.endsAt],
            );
        }
        return { id: p.policyId, updated: true };
      }),
    );
  if (id === 'QL24')
    return m.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
        const old = await one(
          c,
          'SELECT * FROM buffet.phien_ban_chinh_sach WHERE ma_id=$1 FOR UPDATE',
          [p.policyId],
        );
        check(old?.status === 'draft', 'Chỉ công bố bản nháp');
        match(
          x,
          await policyDetail(
            { ...x, db: { ...db, management: { ...m, query: c.query } } },
            p.policyId!,
          ),
        );
        const date = z.string().datetime({ offset: true }).parse(b.effectiveAt);
        return one(
          c,
          "UPDATE buffet.phien_ban_chinh_sach SET trang_thai='published',cong_bo_luc=clock_timestamp(),hieu_luc_tu_luc=$2 WHERE ma_id=$1 RETURNING *",
          [p.policyId, date],
        );
      }),
    );
  if (id === 'QL25') {
    const bank = await one(
      db.finance,
      'SELECT * FROM buffet.tai_khoan_nhan_tien WHERE dang_hoat_dong ORDER BY tao_luc DESC LIMIT 1',
    );
    return { bankAccount: bank ?? null, etag: bank ? etag(bank) : null };
  }
  if (id === 'QL26')
    return db.finance.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
        schemas.bank.parse({
          bankName: b.bankName,
          accountNumber: b.accountNumber,
          accountHolder: b.accountHolder,
        });
        check(
          typeof b.bankBin === 'string' && /^[0-9]{6}$/.test(b.bankBin),
          'bankBin must contain six digits',
          422,
          'INVALID_BANK_BIN',
        );
        check(
          /^[0-9]{6,19}$/.test(b.accountNumber),
          'VietQR accountNumber must contain 6 to 19 digits',
          422,
          'INVALID_BANK_ACCOUNT_NUMBER',
        );
        await c.query("SELECT pg_advisory_xact_lock(hashtextextended('bank-config',0))");
        const current = await one(
          c,
          'SELECT * FROM buffet.tai_khoan_nhan_tien WHERE dang_hoat_dong ORDER BY tao_luc DESC LIMIT 1 FOR UPDATE',
        );
        if (current) match(x, current);
        else check(x.headers['if-none-match'] === '*', 'Tạo đầu tiên cần If-None-Match:*', 428);
        await c.query(
          'UPDATE buffet.tai_khoan_nhan_tien SET dang_hoat_dong=false WHERE dang_hoat_dong',
        );
        const row = await one(
          c,
          'INSERT INTO buffet.tai_khoan_nhan_tien(ten_ngan_hang,so_tai_khoan,chu_tai_khoan,ma_bin_ngan_hang) VALUES($1,$2,$3,$4) ON CONFLICT(ten_ngan_hang,so_tai_khoan) DO UPDATE SET chu_tai_khoan=excluded.chu_tai_khoan,ma_bin_ngan_hang=excluded.ma_bin_ngan_hang,dang_hoat_dong=true RETURNING *',
          [b.bankName, b.accountNumber, b.accountHolder, b.bankBin],
        );
        return { bankAccount: row, etag: etag(row) };
      }),
    );
  if (id === 'QL27')
    return page(
      x,
      (
        await m.query(
          "SELECT ma_id,ten_dang_nhap,ten_hien_thi,vai_tro,dang_hoat_dong,tao_luc,cap_nhat_luc FROM buffet.tai_khoan WHERE vai_tro='staff' AND ($1::boolean IS NULL OR dang_hoat_dong=$1) AND ($2::text IS NULL OR ten_hien_thi ILIKE $2 OR ten_dang_nhap ILIKE $2) ORDER BY tao_luc,ma_id LIMIT $3 OFFSET $4",
          [
            x.query.active === undefined ? null : x.query.active === 'true',
            x.query.search ? '%' + x.query.search + '%' : null,
            pg.limit + 1,
            pg.offset,
          ],
        )
      ).rows.map((r) => ({ ...r, etag: etag(r) })),
    );
  if (id === 'QL28')
    return run(
      'createAccount',
      schemas.account.parse({
        username: b.username,
        displayName: b.displayName,
        password: b.initialPassword,
        role: 'staff',
      }),
    );
  if (id === 'QL29')
    return m.transaction((c) =>
      receipt(c, x, 'ui:' + id, async () => {
        const data = obj({ displayName: text.optional(), active: z.boolean().optional() }).parse(b);
        const row = await one(
          c,
          "SELECT ma_id,ten_dang_nhap,ten_hien_thi,vai_tro,dang_hoat_dong,tao_luc,cap_nhat_luc FROM buffet.tai_khoan WHERE ma_id=$1 AND vai_tro='staff' FOR UPDATE",
          [p.accountId],
        );
        check(row, 'Không thấy nhân viên', 404);
        match(x, row);
        const active = data.active ?? row.active;
        await c.query(
          'UPDATE buffet.tai_khoan SET ten_hien_thi=$2,dang_hoat_dong=$3,khoa_luc=CASE WHEN $3 THEN NULL ELSE clock_timestamp() END,cap_nhat_luc=clock_timestamp() WHERE ma_id=$1',
          [p.accountId, data.displayName ?? row.display_name, active],
        );
        if (!active)
          await c.query(
            'UPDATE buffet.phien_dang_nhap SET thu_hoi_luc=clock_timestamp() WHERE tai_khoan_id=$1 AND thu_hoi_luc IS NULL',
            [p.accountId],
          );
        return { id: p.accountId, active };
      }),
    );
  if (id === 'QL30') {
    check(
      await one(m, "SELECT ma_id FROM buffet.tai_khoan WHERE ma_id=$1 AND vai_tro='staff'", [
        p.accountId,
      ]),
      'Không thấy nhân viên',
      404,
    );
    return run('password', schemas.password.parse({ password: b.newPassword }));
  }
  if (id === 'QL07') {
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
  if (id === 'QL08') {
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
  if (/^QL0[1-6]$/.test(id)) {
    const from = z.string().date().parse(x.query.fromBusinessDate),
      to = z.string().date().parse(x.query.toBusinessDate);
    check(from <= to, 'Khoảng ngày không hợp lệ', 400);
    const end = new Date(to + 'T00:00:00Z');
    end.setUTCDate(end.getUTCDate() + 1);
    const ctx = {
      ...x,
      query: { from, to: end.toISOString().slice(0, 10), limit: pg.limit + 1, offset: pg.offset },
    };
    if (id === 'QL03') return page(x, await reports('cashFlow', ctx));
    if (id === 'QL04') {
      const rows = await reports('guestReport', {
        ...ctx,
        query: { ...ctx.query, limit: 100000, offset: 0 },
      });
      const grouped = new Map<string, any>();
      for (const row of rows) {
        const day = String(row.day);
        const key =
          x.query.groupBy === 'year'
            ? day.slice(0, 4)
            : x.query.groupBy === 'month'
              ? day.slice(0, 7)
              : day;
        const value = grouped.get(key) ?? {
          day: key,
          visits: 0,
          participants: 0,
          adults: 0,
          children: 0,
        };
        for (const field of ['visits', 'participants', 'adults', 'children'])
          value[field] += Number(row[field]);
        grouped.set(key, value);
      }
      return page(x, [...grouped.values()].slice(pg.offset, pg.offset + pg.limit + 1));
    }
    if (id === 'QL01') {
      const revenue = await reports('revenue', {
        ...ctx,
        query: { ...ctx.query, limit: 100000, offset: 0 },
      });
      const visits = await reports('visitReport', {
        ...ctx,
        query: { ...ctx.query, limit: 100000, offset: 0 },
      });
      return {
        revenueVnd: revenue.reduce((s, r) => s + BigInt(r.revenue_vnd), 0n).toString(),
        cashInVnd: revenue.reduce((s, r) => s + BigInt(r.cash_in_vnd), 0n).toString(),
        cashOutVnd: revenue.reduce((s, r) => s + BigInt(r.cash_out_vnd), 0n).toString(),
        visits: visits.length,
        guests: visits.reduce((s, r) => s + r.participants, 0),
      };
    }
    const action =
      id === 'QL02' || id === 'QL03' ? 'revenue' : id === 'QL06' ? 'waitReport' : 'visitReport';
    const rows = await reports(action, {
      ...ctx,
      query: {
        ...ctx.query,
        limit: id === 'QL02' || id === 'QL03' ? 100000 : pg.limit + 1,
        offset: id === 'QL02' || id === 'QL03' ? 0 : pg.offset,
      },
    });
    if (id === 'QL02' || id === 'QL03') {
      const grouped = new Map<string, any>();
      for (const r of rows) {
        const day = String(r.day).slice(0, 10),
          key =
            x.query.groupBy === 'year'
              ? day.slice(0, 4)
              : x.query.groupBy === 'month'
                ? day.slice(0, 7)
                : day;
        const t = grouped.get(key) ?? {
          period: key,
          revenueVnd: 0n,
          cashInVnd: 0n,
          cashOutVnd: 0n,
        };
        t.revenueVnd += BigInt(r.revenue_vnd);
        t.cashInVnd += BigInt(r.cash_in_vnd);
        t.cashOutVnd += BigInt(r.cash_out_vnd);
        grouped.set(key, t);
      }
      return page(
        x,
        [...grouped.values()].slice(pg.offset, pg.offset + pg.limit + 1).map((r) => ({
          ...r,
          revenueVnd: String(r.revenueVnd),
          cashInVnd: String(r.cashInVnd),
          cashOutVnd: String(r.cashOutVnd),
        })),
      );
    }
    return page(x, rows);
  }
  throw new Error('Unhandled manager contract ' + id);
}
