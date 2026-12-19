// =============================================================================
// MODEL · Tài khoản nhân viên / quản lý: đăng nhập, phiên, mật khẩu.
// Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View.
// =============================================================================
import { z } from 'zod';
import { env } from '../config/env.js';
import { check } from '../utils/errors.js';
import { etag } from '../utils/etag.js';
import { staffNetwork } from '../utils/network.js';
import { digest, hashPassword, token, verifyPassword } from '../utils/security.js';
import { schemas } from '../validators/schemas.js';
import { obj, text } from '../validators/ui.js';
import type { Databases } from './db.js';
import { one } from './db.js';
import type { Context, UIContext } from './shared/context.js';
import { match, page, pagination, receipt } from './shared/context.js';

import { runManagement } from './shared/run.js';

/** Đăng nhập: kiểm mật khẩu, tạo phiên. (thao tác 'login') */
export async function login(x: Context): Promise<any> {
  const { db, body: b } = x,
    m = db.management;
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

/** Tài khoản đang đăng nhập. (thao tác 'me') */
export async function me(x: Context): Promise<any> {
  const { db, actor: a } = x,
    m = db.management;
  return one(
    m,
    'SELECT ma_id,ten_dang_nhap,ten_hien_thi,vai_tro FROM buffet.tai_khoan WHERE ma_id=$1',
    [a.id],
  );
}

/** Đăng xuất: thu hồi phiên. (thao tác 'logout') */
export async function logout(x: Context): Promise<any> {
  const { db, actor: a } = x,
    m = db.management;
  await m.query('UPDATE buffet.phien_dang_nhap SET thu_hoi_luc=now() WHERE ma_id=$1', [
    a.sessionId,
  ]);
  return { loggedOut: true };
}

/** Danh sách tài khoản (API cũ). (thao tác 'accounts') */
export async function list(x: Context): Promise<any> {
  const { db } = x,
    m = db.management;
  return (
    await m.query(
      'SELECT ma_id,ten_dang_nhap,ten_hien_thi,vai_tro,dang_hoat_dong,tao_luc FROM buffet.tai_khoan ORDER BY tao_luc DESC LIMIT $1 OFFSET $2',
      [x.query.limit, x.query.offset],
    )
  ).rows;
}

/** Tạo tài khoản. (thao tác 'createAccount') */
export async function create(x: Context): Promise<any> {
  const { db, body: b, actor: a } = x,
    m = db.management;
  return m.transaction((c) =>
    receipt(c, x, 'createAccount', async () => {
      const hash = await hashPassword(b.password);
      return one(
        c,
        `INSERT INTO buffet.tai_khoan(ten_dang_nhap,ten_hien_thi,mat_khau_hash,vai_tro,nguoi_tao_id) VALUES($1,$2,$3,$4,$5) RETURNING ma_id,ten_dang_nhap,ten_hien_thi,vai_tro,dang_hoat_dong`,
        [b.username, b.displayName, hash, b.role, a.id],
      );
    }),
  );
}

/** Khóa / mở tài khoản. (thao tác 'accountStatus') */
export async function setActive(x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    m = db.management;
  return m.transaction((c) =>
    receipt(c, x, 'accountStatus', async () => {
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended('account-administration',0))");
      const target = await one(c, 'SELECT * FROM buffet.tai_khoan WHERE ma_id=$1 FOR UPDATE', [
        p.accountId,
      ]);
      check(target, 'Không thấy tài khoản', 404);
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
      await c.query(
        'UPDATE buffet.phien_dang_nhap SET thu_hoi_luc=now() WHERE tai_khoan_id=$1 AND thu_hoi_luc IS NULL',
        [target.id],
      );
      return { id: target.id, updated: true };
    }),
  );
}

/** Đặt lại mật khẩu, thu hồi mọi phiên. (thao tác 'password') */
export async function resetPassword(x: Context): Promise<any> {
  const { db, body: b, params: p } = x,
    m = db.management;
  return m.transaction((c) =>
    receipt(c, x, 'password', async () => {
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended('account-administration',0))");
      const target = await one(c, 'SELECT * FROM buffet.tai_khoan WHERE ma_id=$1 FOR UPDATE', [
        p.accountId,
      ]);
      check(target, 'Không thấy tài khoản', 404);
      await c.query(
        'UPDATE buffet.tai_khoan SET mat_khau_hash=$2,cap_nhat_luc=now() WHERE ma_id=$1',
        [target.id, await hashPassword(b.password)],
      );
      await c.query(
        'UPDATE buffet.phien_dang_nhap SET thu_hoi_luc=now() WHERE tai_khoan_id=$1 AND thu_hoi_luc IS NULL',
        [target.id],
      );
      return { id: target.id, updated: true };
    }),
  );
}

/** QL27 · Danh sách nhân viên. */
export async function listEmployees(x: UIContext): Promise<any> {
  const { db } = x,
    m = db.management,
    pg = pagination(x);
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
}

/** QL28 · Tạo tài khoản nhân viên. */
export async function createEmployee(x: UIContext): Promise<any> {
  const { body: b } = x;
  return runManagement(
    x,
    'createAccount',
    schemas.account.parse({
      username: b.username,
      displayName: b.displayName,
      password: b.initialPassword,
      role: 'staff',
    }),
  );
}

/** QL29 · Sửa tên / khóa / mở nhân viên. */
export async function updateEmployee(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    m = db.management;
  return m.transaction((c) =>
    receipt(c, x, 'ui:QL29', async () => {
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
}

/** QL30 · Đặt lại mật khẩu nhân viên. */
export async function resetEmployeeCredentials(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    m = db.management;
  check(
    await one(m, "SELECT ma_id FROM buffet.tai_khoan WHERE ma_id=$1 AND vai_tro='staff'", [
      p.accountId,
    ]),
    'Không thấy nhân viên',
    404,
  );
  return runManagement(x, 'password', schemas.password.parse({ password: b.newPassword }));
}

// ---------------------------------------------------------------------------
// Dùng cho đăng nhập / kiểm tra phiên (controller auth và middleware xác thực)
// ---------------------------------------------------------------------------

/** XT01 / XT02 · Vai trò của một tên đăng nhập (trang nhân viên không nhận tài khoản quản lý và ngược lại). */
export async function roleOf(db: Databases, username: string) {
  return one(db.management, 'SELECT vai_tro FROM buffet.tai_khoan WHERE ten_dang_nhap=$1', [
    username.toLowerCase(),
  ]);
}

/** XT03 / XT04 · Thời điểm hết hạn của phiên đăng nhập. */
export async function sessionExpiry(db: Databases, sessionId: string | undefined) {
  return one(db.management, 'SELECT het_han_luc FROM buffet.phien_dang_nhap WHERE ma_id=$1', [
    sessionId,
  ]);
}

/** Tìm tài khoản theo token phiên còn hạn (middleware xác thực gọi). */
export async function findBySessionToken(db: Databases, credential: string) {
  return one(
    db.management,
    `SELECT a.ma_id,a.vai_tro,s.ma_id AS session_id FROM buffet.phien_dang_nhap s JOIN buffet.tai_khoan a ON a.ma_id=s.tai_khoan_id WHERE s.ma_bam_token=$1 AND s.thu_hoi_luc IS NULL AND s.het_han_luc>now() AND a.dang_hoat_dong`,
    [digest(credential)],
  );
}
