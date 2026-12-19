// =============================================================================
// MODEL · Gói & chính sách giá: phiên bản, bản nháp, công bố.
// Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View.
// =============================================================================
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { check } from '../utils/errors.js';
import { etag } from '../utils/etag.js';
import { schemas } from '../validators/schemas.js';
import { obj, text, uid } from '../validators/ui.js';
import { one } from './db.js';
import type { Context, UIContext } from './shared/context.js';
import { match, page, pagination, receipt } from './shared/context.js';

import { runManagement } from './shared/run.js';

/** Giá một mức (gói / gia hạn, người lớn / trẻ em) lấy từ ảnh chụp chính sách lúc mở lượt. */
export function policyRate(v: any, kind: string, minutes: number, age: string): string {
  const r = v.policy_snapshot.rates.find(
    (r: any) => r.rate_kind === kind && r.duration_minutes === minutes && r.age_category === age,
  );
  check(r, 'Thiếu mức giá trong snapshot');
  return String(r.amount_vnd);
}

/** Một phiên bản chính sách kèm bảng giá và các đợt ưu đãi. */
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

/** Phiên bản chính sách (API cũ). (thao tác 'policies') */
export async function list(x: Context): Promise<any> {
  const { db } = x,
    m = db.management;
  return (
    await m.query(
      'SELECT * FROM buffet.phien_ban_chinh_sach ORDER BY hieu_luc_tu_luc DESC LIMIT $1 OFFSET $2',
      [x.query.limit, x.query.offset],
    )
  ).rows;
}

/** Tạo phiên bản chính sách. (thao tác 'createPolicy') */
export async function create(x: Context): Promise<any> {
  const { db, body: b, actor: a } = x,
    m = db.management;
  return m.transaction((c) =>
    receipt(c, x, 'createPolicy', async () => {
      const tuples = new Set(b.rates.map((r: any) => `${r.kind}:${r.minutes}:${r.age}`));
      check(
        tuples.size === 8 &&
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
        'Cần đủ 8 mức giá không trùng',
        400,
      );
      for (const kind of ['package', 'extension'])
        for (const minutes of kind === 'package' ? [60, 90] : [30, 60]) {
          const adult = b.rates.find(
            (r: any) => r.kind === kind && r.minutes === minutes && r.age === 'adult',
          );
          const child = b.rates.find(
            (r: any) => r.kind === kind && r.minutes === minutes && r.age === 'child',
          );
          check(
            BigInt(child.amount) * 100n === BigInt(adult.amount) * BigInt(b.childPayPercent),
            'Giá trẻ em không đúng tỷ lệ',
            400,
          );
        }

      const v = (await one(
        c,
        `INSERT INTO buffet.phien_ban_chinh_sach(ma_phien_ban,ten,hieu_luc_tu_luc,tuoi_tre_em_duoi_muc,phan_tram_gia_tre_em,nguoi_tao_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
        [b.versionCode, b.name, b.effectiveAt, b.childUnderAge, b.childPayPercent, a.id],
      ))!;
      for (const r of b.rates)
        await c.query(
          'INSERT INTO buffet.muc_gia_chinh_sach(phien_ban_chinh_sach_id,loai_muc_gia,thoi_luong_phut,nhom_tuoi,so_tien_vnd) VALUES($1,$2,$3,$4,$5)',
          [v.id, r.kind, r.minutes, r.age, r.amount],
        );
      for (const pr of b.promotions) {
        check(new Date(pr.endsAt) > new Date(pr.startsAt), 'Khoảng ưu đãi sai', 400);
        await c.query(
          'INSERT INTO buffet.khuyen_mai_chinh_sach(phien_ban_chinh_sach_id,ten,khuyen_mai_bat_dau_luc,khuyen_mai_ket_thuc_luc) VALUES($1,$2,$3,$4)',
          [v.id, pr.name, pr.startsAt, pr.endsAt],
        );
      }

      return v;
    }),
  );
}

/** Công bố chính sách (API cũ). (thao tác 'publishPolicy') */
export async function publish(x: Context): Promise<any> {
  const { db, params: p } = x,
    m = db.management;
  return m.transaction((c) =>
    receipt(c, x, 'publishPolicy', async () => {
      const r = await one(
        c,
        "UPDATE buffet.phien_ban_chinh_sach SET trang_thai='published',cong_bo_luc=now() WHERE ma_id=$1 AND trang_thai='draft' RETURNING *",
        [p.policyId],
      );
      check(r, 'Chính sách không ở bản nháp');
      return r;
    }),
  );
}

/** CC01 · Thông tin quán và giá gói công khai. */
export async function publicInfo(x: UIContext): Promise<any> {
  const { db } = x,
    m = db.management;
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

/** QL20 · Các phiên bản chính sách. */
export async function listForManager(x: UIContext): Promise<any> {
  const { db } = x,
    m = db.management,
    pg = pagination(x);
  return page(
    x,
    (
      await m.query(
        'SELECT * FROM buffet.phien_ban_chinh_sach WHERE ($1::text IS NULL OR trang_thai=$1) ORDER BY hieu_luc_tu_luc DESC,ma_id LIMIT $2 OFFSET $3',
        [x.query.status ?? null, pg.limit + 1, pg.offset],
      )
    ).rows,
  );
}

/** QL21 · Chi tiết một phiên bản. */
export async function detailForManager(x: UIContext): Promise<any> {
  const { params: p } = x;
  const policy = await policyDetail(x, p.policyId!);
  return { policy, etag: etag(policy) };
}

/** QL22 · Tạo bản nháp chính sách. */
export async function createDraft(x: UIContext): Promise<any> {
  const { body: b } = x;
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
  return runManagement(
    x,
    'createPolicy',
    schemas.policy.parse({
      ...data,
      versionCode: data.versionCode ?? 'POL-' + randomUUID(),
      effectiveAt: data.effectiveAt ?? new Date().toISOString(),
    }),
  );
}

/** QL23 · Sửa bản nháp. */
export async function updateDraft(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    m = db.management;
  return m.transaction((c) =>
    receipt(c, x, 'ui:QL23', async () => {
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
        await c.query('DELETE FROM buffet.khuyen_mai_chinh_sach WHERE phien_ban_chinh_sach_id=$1', [
          p.policyId,
        ]);
        for (const r of data.promotions)
          await c.query(
            'INSERT INTO buffet.khuyen_mai_chinh_sach(phien_ban_chinh_sach_id,ten,khuyen_mai_bat_dau_luc,khuyen_mai_ket_thuc_luc) VALUES($1,$2,$3,$4)',
            [p.policyId, r.name, r.startsAt, r.endsAt],
          );
      }
      return { id: p.policyId, updated: true };
    }),
  );
}

/** QL24 · Công bố bản nháp. */
export async function publishDraft(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    m = db.management;
  return m.transaction((c) =>
    receipt(c, x, 'ui:QL24', async () => {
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
}
