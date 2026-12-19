// =============================================================================
// MODEL · Vé khách trong lượt: thêm khách, khách rời, sửa ghi nhầm.
// Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View.
// =============================================================================
import { z } from 'zod';
import { check } from '../utils/errors.js';
import { count, obj, text, uid } from '../validators/ui.js';
import type { Connection } from './db.js';
import { one } from './db.js';
import type { Context, UIContext } from './shared/context.js';
import {
  assertMutable,
  lockOwnVisit,
  lockVisit,
  ownVisit,
  receipt,
  resolveVisitId,
} from './shared/context.js';

import { policyRate } from './policy.model.js';
import { runOperation } from './shared/run.js';

/** Tạo vé cho người lớn / trẻ em theo giá ảnh chụp của lượt. */
export async function addTickets(c: Connection, v: any, b: any, actorId: string) {
  let no = Number(
    (await one(
      c,
      'SELECT COALESCE(max(so_ve),0) AS n FROM buffet.ve_khach WHERE luot_buffet_id=$1',
      [v.id],
    ))!.n,
  );
  const result = [];
  for (const age of ['adult', 'child'])
    for (let i = 0; i < b[age === 'adult' ? 'adultCount' : 'childCount']; i++)
      result.push(
        await one(
          c,
          `INSERT INTO buffet.ve_khach(luot_buffet_id,so_ve,nhom_tuoi,goi_ban_dau_phut,tien_ve_ban_dau_vnd,tham_gia_luc,nguoi_ghi_nhan_id) VALUES($1,$2,$3,$4,$5,COALESCE($7::timestamptz,clock_timestamp()),$6) RETURNING *`,
          [
            v.id,
            ++no,
            age,
            v.current_package_minutes,
            policyRate(v, 'package', v.current_package_minutes, age),
            actorId,
            b.paperOccurredAt ?? null,
          ],
        ),
      );
  return result;
}

/** Danh sách vé của lượt. (thao tác 'tickets') */
export async function list(x: Context): Promise<any> {
  const { db, params: p } = x,
    o = db.operations;
  ownVisit(x);
  const page = [x.query.limit, x.query.offset];
  return (
    await o.query(
      'SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1 ORDER BY so_ve LIMIT $2 OFFSET $3',
      [p.visitId, ...page],
    )
  ).rows;
}

/** Thêm khách đến muộn. (thao tác 'addGuests') */
export async function addGuests(x: Context): Promise<any> {
  const { db, body: b, actor: a } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'addGuests', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      const v = await lockOwnVisit(c, x, visitId);
      await assertMutable(x, c, visitId);
      return addTickets(c, v, b, a.id);
    }),
  );
  return result;
}

/** Ghi khách rời theo vé. (thao tác 'depart') */
export async function depart(x: Context): Promise<any> {
  const { db, body: b } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'depart', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      await lockOwnVisit(c, x, visitId);
      check(new Set(b.ticketIds).size === b.ticketIds.length, 'Vé bị trùng', 400);
      const tickets = (
        await c.query(
          'SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1 AND ma_id=ANY($2::uuid[]) AND huy_hieu_luc IS NULL AND roi_di_luc IS NULL FOR UPDATE',
          [visitId, b.ticketIds],
        )
      ).rows;
      check(tickets.length === b.ticketIds.length, 'Có vé không hợp lệ');
      await c.query(
        'UPDATE buffet.ve_khach SET roi_di_luc=COALESCE($2::timestamptz,clock_timestamp()) WHERE ma_id=ANY($1::uuid[])',
        [b.ticketIds, b.paperOccurredAt ?? null],
      );
      return { departed: b.ticketIds };
    }),
  );
  return result;
}

/** Sửa nhóm tuổi của vé. (thao tác 'correctTicket') */
export async function correctAge(x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'correctTicket', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      const v = await lockOwnVisit(c, x, visitId);
      await assertMutable(x, c, visitId);
      const t = await one(
        c,
        'SELECT * FROM buffet.ve_khach WHERE ma_id=$1 AND luot_buffet_id=$2 AND huy_hieu_luc IS NULL FOR UPDATE',
        [p.ticketId, visitId],
      );
      check(t, 'Không thấy vé', 404);
      check(t.age_category !== b.ageCategory, 'Nhóm tuổi không thay đổi');
      await c.query(
        `INSERT INTO buffet.hieu_chinh_so_khach(luot_buffet_id,ve_khach_id,ten_truong_du_lieu,gia_tri_truoc_json,gia_tri_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,'age_category',$3,$4,$5,$6)`,
        [
          visitId,
          t.id,
          JSON.stringify(t.age_category),
          JSON.stringify(b.ageCategory),
          b.reason,
          a.id,
        ],
      );
      await c.query(
        'UPDATE buffet.ve_khach SET nhom_tuoi=$2,tien_ve_ban_dau_vnd=$3 WHERE ma_id=$1',
        [t.id, b.ageCategory, policyRate(v, 'package', t.initial_package_minutes, b.ageCategory)],
      );
      const charges = (
        await c.query(
          `SELECT tc.*,ch.so_phut_them FROM buffet.phi_thoi_gian_ve tc JOIN buffet.thay_doi_thoi_gian ch ON ch.ma_id=tc.thay_doi_thoi_gian_id WHERE tc.ve_khach_id=$1 FOR UPDATE OF tc`,
          [t.id],
        )
      ).rows;
      for (const ch of charges) {
        const prev = await one(
          c,
          'SELECT * FROM buffet.hieu_chinh_phi_ve WHERE phi_thoi_gian_ve_id=$1 ORDER BY lan_hieu_chinh DESC LIMIT 1',
          [ch.id],
        );
        const next =
          ch.charge_kind === 'extension'
            ? BigInt(policyRate(v, 'extension', ch.added_minutes, b.ageCategory))
            : BigInt(policyRate(v, 'package', 90, b.ageCategory)) -
              BigInt(policyRate(v, 'package', 60, b.ageCategory));
        await c.query(
          `INSERT INTO buffet.hieu_chinh_phi_ve(phi_thoi_gian_ve_id,lan_hieu_chinh,so_tien_truoc_vnd,so_tien_sau_vnd,ly_do,chi_tiet_truoc_json,chi_tiet_sau_json,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            ch.id,
            (prev?.correction_no ?? 0) + 1,
            prev?.amount_after_vnd ?? ch.amount_vnd,
            String(next),
            b.reason,
            JSON.stringify({ age: t.age_category }),
            JSON.stringify({ age: b.ageCategory }),
            a.id,
          ],
        );
      }

      return { id: t.id, ageCategory: b.ageCategory };
    }),
  );
  return result;
}

/** Vô hiệu một vé ghi nhầm. (thao tác 'invalidateTicket') */
export async function invalidate(x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  const visitId = await resolveVisitId(x);
  const result = await o.transaction((c) =>
    receipt(c, x, 'invalidateTicket', async () => {
      check(visitId, 'Không thấy tài nguyên', 404);
      await lockOwnVisit(c, x, visitId);
      await assertMutable(x, c, visitId);
      const ticket = await one(
        c,
        'SELECT * FROM buffet.ve_khach WHERE ma_id=$1 AND luot_buffet_id=$2 AND huy_hieu_luc IS NULL FOR UPDATE',
        [p.ticketId, visitId],
      );
      check(ticket, 'Không thấy vé hợp lệ', 404);
      check(
        Number(
          (await one(
            c,
            'SELECT count(*)::int AS n FROM buffet.ve_khach WHERE luot_buffet_id=$1 AND huy_hieu_luc IS NULL',
            [visitId],
          ))!.n,
        ) > 1,
        'Không vô hiệu vé cuối cùng qua API này',
      );
      await c.query(
        'UPDATE buffet.ve_khach SET huy_hieu_luc=clock_timestamp(),nguoi_huy_hieu_id=$2,ly_do_huy_hieu=$3 WHERE ma_id=$1',
        [ticket.id, a.id, b.reason],
      );
      await c.query(
        "INSERT INTO buffet.hieu_chinh_so_khach(luot_buffet_id,ve_khach_id,ten_truong_du_lieu,gia_tri_truoc_json,gia_tri_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,'ticket_count','1','0',$3,$4)",
        [visitId, ticket.id, b.reason, a.id],
      );
      return { id: ticket.id, invalidated: true };
    }),
  );
  return result;
}

/** NV05 · Thêm khách đến muộn. */
export async function addLateGuests(x: UIContext): Promise<any> {
  const { params: p, actor: a } = x;
  return runOperation(x, 'addGuests');
}

/** NV06 · Ghi người lớn / trẻ em rời bàn. */
export async function recordDepartures(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    o = db.operations;
  if (b.ticketIds) return runOperation(x, 'depart');
  const data = obj({ adultCount: count, childCount: count, reason: text.optional() }).parse(b);
  return o.transaction((c) =>
    receipt(c, x, 'ui:NV06', async () => {
      await lockVisit(c, p.visitId!);
      const ids = [];
      for (const age of ['adult', 'child']) {
        const n = data[age === 'adult' ? 'adultCount' : 'childCount'];
        const rows = (
          await c.query(
            'SELECT ma_id FROM buffet.ve_khach WHERE luot_buffet_id=$1 AND nhom_tuoi=$2 AND roi_di_luc IS NULL AND huy_hieu_luc IS NULL ORDER BY so_ve FOR UPDATE',
            [p.visitId, age],
          )
        ).rows;
        check(rows.length >= n, 'Số người rời vượt số còn dùng');
        ids.push(...rows.slice(0, n).map((t) => t.id));
      }
      check(ids.length, 'Phải có người rời', 400);
      await c.query(
        'UPDATE buffet.ve_khach SET roi_di_luc=clock_timestamp() WHERE ma_id=ANY($1::uuid[])',
        [ids],
      );
      return { departed: ids };
    }),
  );
}

/** NV07 · Sửa ghi nhầm số khách. */
export async function correctGuestCount(x: UIContext): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  const data = obj({
    corrections: z
      .array(
        obj({
          ticketId: uid,
          fieldName: z.enum(['age_category', 'joined_at', 'departed_at']),
          expectedBefore: z.any(),
          correctedValue: z.any(),
        }),
      )
      .min(1),
    reason: text,
  }).parse(b);
  return o.transaction((c) =>
    receipt(c, x, 'ui:NV07', async () => {
      await assertMutable(x, c, p.visitId!);
      for (const corr of data.corrections) {
        const t = await one(
          c,
          'SELECT * FROM buffet.ve_khach WHERE ma_id=$1 AND luot_buffet_id=$2 FOR UPDATE',
          [corr.ticketId, p.visitId],
        );
        check(t, 'Không thấy vé', 404);
        check(
          JSON.stringify(
            t[corr.fieldName] instanceof Date ? t[corr.fieldName].toISOString() : t[corr.fieldName],
          ) === JSON.stringify(corr.expectedBefore),
          'Giá trị trước đã đổi',
        );
        if (corr.fieldName === 'age_category') {
          const age = z.enum(['adult', 'child']).parse(corr.correctedValue);
          check(age !== t.age_category, 'Nhóm tuổi không thay đổi');
          const visit = await lockVisit(c, p.visitId!);
          await c.query(
            'INSERT INTO buffet.hieu_chinh_so_khach(luot_buffet_id,ve_khach_id,ten_truong_du_lieu,gia_tri_truoc_json,gia_tri_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7)',
            [
              p.visitId,
              t.id,
              corr.fieldName,
              JSON.stringify(t.age_category),
              JSON.stringify(age),
              data.reason,
              a.id,
            ],
          );
          await c.query(
            'UPDATE buffet.ve_khach SET nhom_tuoi=$2,tien_ve_ban_dau_vnd=$3 WHERE ma_id=$1',
            [t.id, age, policyRate(visit, 'package', t.initial_package_minutes, age)],
          );
          const charges = (
            await c.query(
              'SELECT ch.*,tc.so_phut_them FROM buffet.phi_thoi_gian_ve ch JOIN buffet.thay_doi_thoi_gian tc ON tc.ma_id=ch.thay_doi_thoi_gian_id WHERE ch.ve_khach_id=$1 FOR UPDATE OF ch',
              [t.id],
            )
          ).rows;
          for (const ch of charges) {
            const prev = await one(
              c,
              'SELECT * FROM buffet.hieu_chinh_phi_ve WHERE phi_thoi_gian_ve_id=$1 ORDER BY lan_hieu_chinh DESC LIMIT 1',
              [ch.id],
            );
            const value =
              ch.charge_kind === 'upgrade'
                ? String(
                    BigInt(policyRate(visit, 'package', 90, age)) -
                      BigInt(policyRate(visit, 'package', 60, age)),
                  )
                : policyRate(visit, 'extension', ch.added_minutes, age);
            await c.query(
              'INSERT INTO buffet.hieu_chinh_phi_ve(phi_thoi_gian_ve_id,lan_hieu_chinh,so_tien_truoc_vnd,so_tien_sau_vnd,chi_tiet_truoc_json,chi_tiet_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
              [
                ch.id,
                (prev?.correction_no ?? 0) + 1,
                prev?.amount_after_vnd ?? ch.amount_vnd,
                value,
                JSON.stringify({ age: t.age_category }),
                JSON.stringify({ age }),
                data.reason,
                a.id,
              ],
            );
          }
          continue;
        }
        const corrected =
          corr.correctedValue === null
            ? null
            : z.string().datetime({ offset: true }).parse(corr.correctedValue);
        if (corr.fieldName === 'joined_at')
          check(
            corrected !== null && new Date(corrected) <= new Date(t.departed_at ?? Date.now()),
            'Mốc tham gia không hợp lệ',
          );
        else
          check(
            corrected === null || new Date(corrected) >= new Date(t.joined_at),
            'Mốc rời không hợp lệ',
          );
        const column = corr.fieldName === 'joined_at' ? 'tham_gia_luc' : 'roi_di_luc';
        await c.query(`UPDATE buffet.ve_khach SET ${column}=$2 WHERE ma_id=$1`, [t.id, corrected]);
        await c.query(
          'INSERT INTO buffet.hieu_chinh_so_khach(luot_buffet_id,ve_khach_id,ten_truong_du_lieu,gia_tri_truoc_json,gia_tri_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7)',
          [
            p.visitId,
            t.id,
            corr.fieldName,
            JSON.stringify(corr.expectedBefore),
            JSON.stringify(corrected),
            data.reason,
            a.id,
          ],
        );
      }
      return { corrected: data.corrections.length };
    }),
  );
}

/** NV11 · Sửa khoản nâng / gia hạn ghi nhầm. */
export async function correctTimeCharge(x: UIContext): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    o = db.operations;
  const data = obj({
    correctedAmountVnd: z.string().regex(/^\d{1,15}$/),
    detailAfter: z.record(z.unknown()).default({}),
    reason: text,
  }).parse(b);
  return o.transaction((c) =>
    receipt(c, x, 'ui:NV11', async () => {
      const found = await one(c, 'SELECT * FROM buffet.phi_thoi_gian_ve WHERE ma_id=$1', [
        p.chargeId,
      ]);
      check(found, 'Không thấy phí', 404);
      const v = await assertMutable(x, c, found.visit_id);
      const charge = await one(
        c,
        'SELECT * FROM buffet.phi_thoi_gian_ve WHERE ma_id=$1 FOR UPDATE',
        [p.chargeId],
      );
      const t = await one(c, 'SELECT * FROM buffet.ve_khach WHERE ma_id=$1', [charge!.ticket_id]);
      const change = await one(c, 'SELECT * FROM buffet.thay_doi_thoi_gian WHERE ma_id=$1', [
        charge!.time_change_id,
      ]);
      const expected =
        charge!.charge_kind === 'upgrade'
          ? String(
              BigInt(policyRate(v, 'package', 90, t!.age_category)) -
                BigInt(policyRate(v, 'package', 60, t!.age_category)),
            )
          : policyRate(v, 'extension', change!.added_minutes, t!.age_category);
      check(data.correctedAmountVnd === expected, 'Phí sửa phải đúng snapshot chính sách');
      const prev = await one(
        c,
        'SELECT * FROM buffet.hieu_chinh_phi_ve WHERE phi_thoi_gian_ve_id=$1 ORDER BY lan_hieu_chinh DESC LIMIT 1',
        [p.chargeId],
      );
      return one(
        c,
        'INSERT INTO buffet.hieu_chinh_phi_ve(phi_thoi_gian_ve_id,lan_hieu_chinh,so_tien_truoc_vnd,so_tien_sau_vnd,chi_tiet_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',
        [
          p.chargeId,
          (prev?.correction_no ?? 0) + 1,
          prev?.amount_after_vnd ?? charge!.amount_vnd,
          data.correctedAmountVnd,
          JSON.stringify(data.detailAfter),
          data.reason,
          a.id,
        ],
      );
    }),
  );
}
