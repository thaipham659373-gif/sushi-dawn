import type { Context } from './context.js';
import { receipt } from './context.js';
import { one } from '../repositories/database.js';
import { check } from '../utils/errors.js';
import { digest, token, hashPassword, verifyPassword } from '../utils/security.js';
import { env } from '../config/env.js';
import { staffNetwork } from '../middlewares/auth.js';
export async function management(op: string, x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    m = db.management;
  if (op === 'login') {
    const account = await one(
      m,
      'SELECT * FROM buffet.tai_khoan WHERE ten_dang_nhap=$1 AND dang_hoat_dong',
      [b.username.toLowerCase()],
    );
    // Dummy hash prevents a fast username-existence branch.
    const hash =
      account?.password_hash ?? 'scrypt$00000000000000000000000000000000$' + '0'.repeat(128);
    const valid = await verifyPassword(b.password, hash);
    check(account && valid, 'Tên đăng nhập hoặc mật khẩu sai', 401);
    if (account.role === 'staff')
      check(staffNetwork(x.query.clientIp), 'Nhân viên cần mạng quán', 403);
    const raw = token();
    await m.query(
      "INSERT INTO buffet.phien_dang_nhap(tai_khoan_id,ma_bam_token,het_han_luc) VALUES($1,$2,now()+($3*interval '1 hour'))",
      [account.id, digest(raw), env.sessionHours],
    );
    return {
      token: raw,
      expiresInSeconds: env.sessionHours * 3600,
      account: { id: account.id, displayName: account.display_name, role: account.role },
    };
  }
  if (op === 'me')
    return one(
      m,
      'SELECT ma_id,ten_dang_nhap,ten_hien_thi,vai_tro FROM buffet.tai_khoan WHERE ma_id=$1',
      [a.id],
    );
  if (op === 'logout') {
    await m.query('UPDATE buffet.phien_dang_nhap SET thu_hoi_luc=now() WHERE ma_id=$1', [
      a.sessionId,
    ]);
    return { loggedOut: true };
  }
  if (op === 'accounts')
    return (
      await m.query(
        'SELECT ma_id,ten_dang_nhap,ten_hien_thi,vai_tro,dang_hoat_dong,tao_luc FROM buffet.tai_khoan ORDER BY tao_luc DESC LIMIT $1 OFFSET $2',
        [x.query.limit, x.query.offset],
      )
    ).rows;
  if (op === 'groups')
    return (
      await m.query(
        'SELECT * FROM buffet.nhom_mon ORDER BY thu_tu_hien_thi,ten LIMIT $1 OFFSET $2',
        [x.query.limit, x.query.offset],
      )
    ).rows;
  if (op === 'dishes')
    return (
      await m.query('SELECT * FROM buffet.mon_an ORDER BY thu_tu_hien_thi,ten LIMIT $1 OFFSET $2', [
        x.query.limit,
        x.query.offset,
      ])
    ).rows;
  if (op === 'menu')
    return (
      await m.query(
        `SELECT d.ma_id,d.ten,d.mo_ta,d.quy_cach_phan,d.don_vi_phan,d.phien_ban_noi_dung,d.con_mon,d.khoa_luu_tru_anh,g.ten AS group_name FROM buffet.mon_an d JOIN buffet.nhom_mon g ON g.ma_id=d.nhom_mon_id WHERE d.dang_hoat_dong AND g.dang_hoat_dong ORDER BY g.thu_tu_hien_thi,d.thu_tu_hien_thi,d.ten LIMIT $1 OFFSET $2`,
        [x.query.limit, x.query.offset],
      )
    ).rows;
  if (op === 'policies')
    return (
      await m.query(
        'SELECT * FROM buffet.phien_ban_chinh_sach ORDER BY hieu_luc_tu_luc DESC LIMIT $1 OFFSET $2',
        [x.query.limit, x.query.offset],
      )
    ).rows;
  return m.transaction((c) =>
    receipt(c, x, op, async () => {
      if (op === 'createAccount') {
        const hash = await hashPassword(b.password);
        return one(
          c,
          `INSERT INTO buffet.tai_khoan(ten_dang_nhap,ten_hien_thi,mat_khau_hash,vai_tro,nguoi_tao_id) VALUES($1,$2,$3,$4,$5) RETURNING ma_id,ten_dang_nhap,ten_hien_thi,vai_tro,dang_hoat_dong`,
          [b.username, b.displayName, hash, b.role, a.id],
        );
      }
      if (op === 'accountStatus' || op === 'password') {
        await c.query("SELECT pg_advisory_xact_lock(hashtextextended('account-administration',0))");
        const target = await one(c, 'SELECT * FROM buffet.tai_khoan WHERE ma_id=$1 FOR UPDATE', [
          p.accountId,
        ]);
        check(target, 'Không thấy tài khoản', 404);
        if (op === 'accountStatus') {
          check(a.id !== target.id || b.active, 'Không tự khóa tài khoản đang sử dụng');
          if (target.role === 'manager' && !b.active) {
            const n = await one(
              c,
              "SELECT count(*)::int AS n FROM buffet.tai_khoan WHERE vai_tro='manager' AND dang_hoat_dong",
            );
            check(n!.n > 1, 'Không khóa quản lý cuối cùng');
          }
          await c.query(
            'UPDATE buffet.tai_khoan SET dang_hoat_dong=$2,khoa_luc=CASE WHEN $2 THEN NULL ELSE now() END,cap_nhat_luc=now() WHERE ma_id=$1',
            [target.id, b.active],
          );
        } else
          await c.query(
            'UPDATE buffet.tai_khoan SET mat_khau_hash=$2,cap_nhat_luc=now() WHERE ma_id=$1',
            [target.id, await hashPassword(b.password)],
          );
        await c.query(
          'UPDATE buffet.phien_dang_nhap SET thu_hoi_luc=now() WHERE tai_khoan_id=$1 AND thu_hoi_luc IS NULL',
          [target.id],
        );
        return { id: target.id, updated: true };
      }
      if (op === 'createGroup')
        return one(
          c,
          'INSERT INTO buffet.nhom_mon(ten,thu_tu_hien_thi,dang_hoat_dong) VALUES($1,$2,$3) RETURNING *',
          [b.name, b.sortOrder, b.active],
        );
      if (op === 'updateGroup') {
        const r = await one(
          c,
          'UPDATE buffet.nhom_mon SET ten=$2,thu_tu_hien_thi=$3,dang_hoat_dong=$4,cap_nhat_luc=now() WHERE ma_id=$1 RETURNING *',
          [p.groupId, b.name, b.sortOrder, b.active],
        );
        check(r, 'Không thấy nhóm', 404);
        return r;
      }
      if (op === 'createDish' || op === 'updateDish') {
        check(
          await one(
            c,
            'SELECT ma_id FROM buffet.nhom_mon WHERE ma_id=$1 AND dang_hoat_dong FOR SHARE',
            [b.groupId],
          ),
          'Nhóm món không hoạt động',
          400,
        );
        const values = [
          b.groupId,
          b.name,
          b.description,
          b.portionSpec,
          b.imageStorageKey,
          b.sortOrder,
          b.active,
          a.id,
        ];
        const r =
          op === 'createDish'
            ? await one(
                c,
                `INSERT INTO buffet.mon_an(nhom_mon_id,ten,mo_ta,quy_cach_phan,khoa_luu_tru_anh,thu_tu_hien_thi,dang_hoat_dong,nguoi_cap_nhat_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
                values,
              )
            : await one(
                c,
                `UPDATE buffet.mon_an SET nhom_mon_id=$1,ten=$2,mo_ta=$3,quy_cach_phan=$4,khoa_luu_tru_anh=$5,thu_tu_hien_thi=$6,dang_hoat_dong=$7,nguoi_cap_nhat_id=$8,phien_ban_noi_dung=phien_ban_noi_dung+1,cap_nhat_luc=now() WHERE ma_id=$9 RETURNING *`,
                [...values, p.dishId],
              );
        check(r, 'Không thấy món', 404);
        return r;
      }
      if (op === 'availability') {
        const r = await one(
          c,
          'UPDATE buffet.mon_an SET con_mon=$2,nguoi_cap_nhat_id=$3,cap_nhat_luc=now(),cap_nhat_con_mon_luc=clock_timestamp() WHERE ma_id=$1 AND dang_hoat_dong RETURNING ma_id,con_mon',
          [p.dishId, b.available, a.id],
        );
        check(r, 'Không thấy món', 404);
        return r;
      }
      if (op === 'createPolicy') {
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
      }
      if (op === 'publishPolicy') {
        const r = await one(
          c,
          "UPDATE buffet.phien_ban_chinh_sach SET trang_thai='published',cong_bo_luc=now() WHERE ma_id=$1 AND trang_thai='draft' RETURNING *",
          [p.policyId],
        );
        check(r, 'Chính sách không ở bản nháp');
        return r;
      }
      throw new Error(`Unknown management operation ${op}`);
    }),
  );
}
