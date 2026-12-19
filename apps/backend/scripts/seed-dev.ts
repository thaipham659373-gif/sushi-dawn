/**
 * GHI CHÚ ĐỌC MÃ — scripts/seed-dev.ts
 * Vai trò: Tạo dữ liệu phục vụ chạy thử, chỉ dùng môi trường phát triển.
 * Luồng: Chặn production → chuẩn bị tài khoản/cấu hình → gọi API tạo dữ liệu demo và lượt thử → in các link QR để mở giao diện.
 * Lưu ý: Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích.
 */
// Dữ liệu mẫu để chạy thử frontend trên máy (KHÔNG chạy trên database thật của quán):
// 5 bàn B01–B05, 1 nhân viên, bảng giá, 1 máy in giả lập (để duyệt được đơn), mở lượt bàn B01,
// rồi in link QR từng bàn. Chạy lại nhiều lần được: cái gì có rồi thì bỏ qua.
// Cách chạy (backend đang chạy ở cổng 4000, đã migrate + bootstrap + nhập thực đơn):
//   cd apps/backend && npx tsx scripts/seed-dev.ts
// Tài khoản quản lý mặc định là quanly / quanly-mat-khau-dev (do scripts/lan-dau.mjs tạo);
// tài khoản khác thì đặt BOOTSTRAP_USERNAME và BOOTSTRAP_PASSWORD trước khi chạy.
// Trong VS Code: Terminal > Run Task... > "3. Tạo dữ liệu mẫu + link QR".
import { randomUUID } from 'node:crypto';
import { env } from '../src/config/env.js';
import { connectDatabases } from '../src/repositories/database.js';
import { tableKey } from '../src/services/customer.js';
import { hashPassword } from '../src/utils/security.js';

if (env.production) throw new Error('seed-dev chỉ dùng khi phát triển');
const API = `http://127.0.0.1:${env.port}/api/v1`;
const WEB = process.env.PUBLIC_WEB_URL ?? 'http://localhost:3000';
const ORIGIN = env.origins[0]!;
const managerUser = process.env.BOOTSTRAP_USERNAME || 'quanly';
const managerPassword = process.env.BOOTSTRAP_PASSWORD || 'quanly-mat-khau-dev';
const staffPassword = process.env.SEED_STAFF_PASSWORD ?? 'nhanvien-mat-khau-dev';

const db = connectDatabases();
async function call(method: string, path: string, s?: { cookie: string; csrf: string }, body?: unknown, extra: Record<string, string> = {}) {
  const headers: Record<string, string> = { Origin: ORIGIN, 'X-API-Contract': 'ui-v1', 'Idempotency-Key': randomUUID(), ...extra };
  if (s) Object.assign(headers, { Cookie: s.cookie, 'X-CSRF-Token': s.csrf });
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const j: any = await r.json().catch(() => ({}));
  return { status: r.status, data: j.data, error: j.error, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' };
}
const must = <T extends { status: number; error?: any }>(r: T, what: string) => {
  if (r.status >= 400) throw new Error(`${what}: ${r.status} ${JSON.stringify(r.error)}`);
  return r;
};

try {
  await db.management.query(
    "INSERT INTO buffet.tai_khoan(ten_dang_nhap,ten_hien_thi,mat_khau_hash,vai_tro) VALUES('nhanvien','Nhân viên quầy',$1,'staff') ON CONFLICT DO NOTHING",
    [await hashPassword(staffPassword)],
  );
  for (let i = 1; i <= 5; i++)
    await db.operations.query('INSERT INTO buffet.ban_an(ma,ten_ban) VALUES($1,$2) ON CONFLICT DO NOTHING', ['B0' + i, 'Bàn ' + i]);

  const login = async (role: string, username: string, password: string) => {
    const r = must(await call('POST', `/auth/${role}/sessions`, undefined, { username, password }), 'Đăng nhập ' + role);
    return { cookie: r.cookie, csrf: r.data.csrfToken as string };
  };
  const manager = await login('manager', managerUser, managerPassword);
  const staff = await login('staff', 'nhanvien', staffPassword);

  const policies = must(await call('GET', '/manager/policies', manager), 'Đọc chính sách');
  if (!policies.data.items?.length) {
    // Giá trẻ em = 70% người lớn (backend bắt buộc tỷ lệ này).
    const rates: unknown[] = [];
    for (const kind of ['package', 'extension'])
      for (const minutes of kind === 'package' ? [60, 90] : [30, 60])
        for (const age of ['adult', 'child']) {
          const adult = kind === 'package' ? (minutes === 60 ? 300000 : 400000) : 100000;
          rates.push({ kind, minutes, age, amount: String(age === 'adult' ? adult : adult * 0.7) });
        }
    const policy = must(await call('POST', '/manager/policies', manager, { name: 'Giá thử nghiệm', rates }), 'Tạo chính sách').data;
    const form = must(await call('GET', `/manager/policies/${policy.id}`, manager), 'Đọc chính sách').data;
    must(
      await call('POST', `/manager/policies/${policy.id}/publish`, manager, { effectiveAt: '2020-01-01T00:00:00Z' }, { 'If-Match': form.etag }),
      'Áp dụng chính sách',
    );
  }

  // Duyệt đơn (NV19) tạo phiếu bếp nên cần ít nhất một máy in đang hoạt động. Máy in thật chưa có,
  // nên tạo máy giả lập (simulation): việc in nằm trong hàng đợi, không gửi ra máy nào.
  const printer = await db.operations.query('SELECT 1 FROM buffet.may_in WHERE dang_hoat_dong LIMIT 1');
  if (!printer.rowCount) {
    await db.operations.query(
      "INSERT INTO buffet.may_in(ma,ten,che_do_ket_noi) VALUES('BEP-01','Máy in bếp (giả lập)','simulation') ON CONFLICT (ma) DO UPDATE SET dang_hoat_dong=true",
    );
    console.log('Đã tạo máy in giả lập BEP-01 (để duyệt được đơn).');
  }

  const tables = (await db.operations.query("SELECT * FROM buffet.ban_an WHERE ma LIKE 'B0%' ORDER BY ma")).rows;
  const b01 = tables.find((t: any) => t.code === 'B01');
  if (!b01) throw new Error('Không thấy bàn B01 trong database');
  const open = await call('POST', `/staff/tables/${b01.id}/visits`, staff, { adultCount: 2, childCount: 1, packageMinutes: 90 });
  console.log(open.status < 400 ? 'Đã mở lượt bàn B01 (2 người lớn, 1 trẻ em, gói 90 phút).' : 'Bàn B01 đã có lượt mở sẵn.');
  console.log('\nLink QR (mở trên trình duyệt; bàn chưa mở lượt sẽ hiện màn chờ):');
  for (const t of tables) console.log(`  ${t.code}: ${WEB}/ban/${t.code}?k=${tableKey(t.id)}`);
  console.log(`\nNhân viên: nhanvien / ${staffPassword === 'nhanvien-mat-khau-dev' ? staffPassword : '(SEED_STAFF_PASSWORD)'}`);
} finally {
  await Promise.all(Object.values(db).map((c: any) => c.close()));
}
