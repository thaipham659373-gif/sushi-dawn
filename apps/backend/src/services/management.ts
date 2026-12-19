/**
 * GHI CHÚ ĐỌC MÃ — src/services/management.ts
 * Vai trò: Nghiệp vụ tài khoản, nhóm món, món ăn và chính sách.
 * Luồng: Nhận action → xử lý đọc/đăng nhập hoặc mở transaction management → kiểm tra điều kiện và receipt → gọi repository → trả dữ liệu.
 * Điểm đọc: management.
 */
import { env } from '../config/env.js';
import type { Context } from '../models/context.js';
import * as queries from '../repositories/management.repository.js';
import { check } from '../utils/errors.js';
import { staffNetwork } from '../utils/network.js';
import { digest, hashPassword, token, verifyPassword } from '../utils/security.js';
import { receipt } from './context.js';
export async function management(op: string, x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    m = db.management;
  if (op === 'login') {
    const account = await queries.findTaiKhoanForLogin(m, [b.username.toLowerCase()]);
    // Dummy hash prevents a fast username-existence branch.
    const hash =
      account?.password_hash ?? 'scrypt$00000000000000000000000000000000$' + '0'.repeat(128);
    const valid = await verifyPassword(b.password, hash);
    check(account && valid, 'Tên đăng nhập hoặc mật khẩu sai', 401);
    if (account.role === 'staff')
      check(staffNetwork(x.query.clientIp), 'Nhân viên cần mạng quán', 403);
    const raw = token();
    await queries.insertPhienDangNhapForLogin(m, [account.id, digest(raw), env.sessionHours]);
    return {
      token: raw,
      expiresInSeconds: env.sessionHours * 3600,
      account: { id: account.id, displayName: account.display_name, role: account.role },
    };
  }
  if (op === 'me') return queries.findTaiKhoanForMe(m, [a.id]);
  if (op === 'logout') {
    await queries.updatePhienDangNhapForLogout(m, [a.sessionId]);
    return { loggedOut: true };
  }
  if (op === 'accounts')
    return (await queries.listTaiKhoanForAccounts(m, [x.query.limit, x.query.offset])).rows;
  if (op === 'groups')
    return (await queries.listNhomMonForGroups(m, [x.query.limit, x.query.offset])).rows;
  if (op === 'dishes')
    return (await queries.listMonAnForDishes(m, [x.query.limit, x.query.offset])).rows;
  if (op === 'menu')
    return (await queries.listMonAnForMenu(m, [x.query.limit, x.query.offset])).rows;
  if (op === 'policies')
    return (await queries.listPhienBanChinhSachForPolicies(m, [x.query.limit, x.query.offset]))
      .rows;
  return m.transaction((c) =>
    receipt(c, x, op, async () => {
      if (op === 'createAccount') {
        const hash = await hashPassword(b.password);
        return queries.insertTaiKhoanForCreateAccount(c, [
          b.username,
          b.displayName,
          hash,
          b.role,
          a.id,
        ]);
      }
      if (op === 'accountStatus' || op === 'password') {
        await queries.lockDatabaseForAccountStatus(c);
        const target = await queries.findTaiKhoanForUpdateForAccountStatus(c, [p.accountId]);
        check(target, 'Không thấy tài khoản', 404);
        if (op === 'accountStatus') {
          check(a.id !== target.id || b.active, 'Không tự khóa tài khoản đang sử dụng');
          if (target.role === 'manager' && !b.active) {
            const n = await queries.findTaiKhoanForAccountStatus(c);
            check(n!.n > 1, 'Không khóa quản lý cuối cùng');
          }
          await queries.updateTaiKhoanForAccountStatus(c, [target.id, b.active]);
        } else
          await queries.updateTaiKhoanForAccountStatus2(c, [
            target.id,
            await hashPassword(b.password),
          ]);
        await queries.updatePhienDangNhapForAccountStatus(c, [target.id]);
        return { id: target.id, updated: true };
      }
      if (op === 'createGroup')
        return queries.insertNhomMonForCreateGroup(c, [b.name, b.sortOrder, b.active]);
      if (op === 'updateGroup') {
        const r = await queries.updateNhomMonForUpdateGroup(c, [
          p.groupId,
          b.name,
          b.sortOrder,
          b.active,
        ]);
        check(r, 'Không thấy nhóm', 404);
        return r;
      }
      if (op === 'createDish' || op === 'updateDish') {
        check(
          await queries.findNhomMonForCreateDish(c, [b.groupId]),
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
            ? await queries.insertMonAnForCreateDish(c, values)
            : await queries.updateMonAnForCreateDish(c, [...values, p.dishId]);
        check(r, 'Không thấy món', 404);
        return r;
      }
      if (op === 'availability') {
        const r = await queries.updateMonAnForAvailability(c, [p.dishId, b.available, a.id]);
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
        const v = (await queries.insertPhienBanChinhSachForCreatePolicy(c, [
          b.versionCode,
          b.name,
          b.effectiveAt,
          b.childUnderAge,
          b.childPayPercent,
          a.id,
        ]))!;
        for (const r of b.rates)
          await queries.insertMucGiaChinhSachForCreatePolicy(c, [
            v.id,
            r.kind,
            r.minutes,
            r.age,
            r.amount,
          ]);
        for (const pr of b.promotions) {
          check(new Date(pr.endsAt) > new Date(pr.startsAt), 'Khoảng ưu đãi sai', 400);
          await queries.insertKhuyenMaiChinhSachForCreatePolicy(c, [
            v.id,
            pr.name,
            pr.startsAt,
            pr.endsAt,
          ]);
        }
        return v;
      }
      if (op === 'publishPolicy') {
        const r = await queries.updatePhienBanChinhSachForPublishPolicy(c, [p.policyId]);
        check(r, 'Chính sách không ở bản nháp');
        return r;
      }
      throw new Error(`Unknown management operation ${op}`);
    }),
  );
}
