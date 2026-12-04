// Xóa sạch dữ liệu để chạy lại như app mới cài (CHỈ dùng trên máy phát triển, không chạy trên máy của quán):
//   - xóa rồi tạo lại 3 database sushi_* trong .env: mất hết bàn, lượt, đơn, bill, tiền, nhân viên,
//     chính sách giá, tài khoản nhận chuyển khoản, phiên đăng nhập của khách / nhân viên / quản lý
//   - xóa thư mục lưu trữ của backend (ảnh món, ảnh chứng từ chuyển khoản)
//   - tạo lại bảng (migrate) và tài khoản quản lý quanly / quanly-mat-khau-dev
//   - tùy chế độ: nhập lại thực đơn 68 món + ảnh, tạo 5 bàn B01–B05 và máy in giả lập BEP-01
// Giữ nguyên file .env (khóa QR, mật khẩu postgres). Link QR cũ không dùng được nữa vì bàn được tạo mới.
// Dùng: node scripts/xoa-sach.mjs <che-do>  (hỏi gõ XOA để xác nhận), che-do là:
//   giu-mon-ban GIỮ NGUYÊN thực đơn hiện tại (món, nhóm, ảnh đã sửa), bàn (mã bàn, link QR đã in vẫn dùng được),
//               máy in và tài khoản quản lý; xóa mọi thứ khác. Món đang "hết" được đặt lại thành "còn".
//   co-ban      tạo lại database: thực đơn 68 món gốc, 5 bàn mới B01–B05 (link QR đổi) + máy in giả lập
//   trong-tron  tạo lại database: chỉ còn tài khoản quanly, không món, không bàn
// Trong VS Code: Terminal > Run Task... > npm > "npm: xoa-sach:giu-mon-ban" (hoặc xoa-sach, xoa-sach:trong-tron).
// Phải tắt task "2. Chạy web" trước.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { createInterface } from 'node:readline/promises';

const mode = process.argv[2];
const manager = { username: 'quanly', password: 'quanly-mat-khau-dev' };

const MODES = {
  'giu-mon-ban': 'giữ thực đơn, bàn, máy in, tài khoản quản lý; xóa phần còn lại',
  'co-ban': 'tạo lại database với thực đơn 68 món gốc + 5 bàn mới + máy in giả lập',
  'trong-tron': 'tạo lại database trống trơn',
};
if (!MODES[mode]) {
  console.log(
    'Đã thoát, không xóa gì. Cách dùng: node scripts/xoa-sach.mjs giu-mon-ban | co-ban | trong-tron',
  );
  process.exit(0);
}

const step = (text) => console.log(`\n=== ${text}`);
const fail = (text) => {
  console.error(`\nDỪNG: ${text}`);
  process.exit(1);
};
function run(command, env = {}) {
  const result = spawnSync(command, { shell: true, stdio: 'inherit', env: { ...process.env, ...env } });
  if (result.status !== 0) fail(`lỗi khi chạy "${command}". Đọc thông báo phía trên.`);
}

// ---------- Kiểm tra an toàn ----------
if (!existsSync('.env')) fail('chưa có file .env. Chạy task "1. Cài lần đầu" trước.');
const envText = readFileSync('.env', 'utf8');
const envValue = (key) => envText.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1]?.trim() ?? '';
if (envValue('NODE_ENV') === 'production')
  fail('.env đang là production. Lệnh này chỉ dành cho máy phát triển.');

const urls = ['MANAGEMENT_DATABASE_URL', 'OPERATIONS_DATABASE_URL', 'FINANCE_DATABASE_URL'].map((key) => {
  const value = envValue(key);
  if (!value) fail(`.env thiếu ${key}.`);
  return new URL(value);
});
const names = urls.map((u) => decodeURIComponent(u.pathname.slice(1)));
for (const name of names)
  if (!/^sushi_[a-z0-9_]+$/.test(name)) fail(`tên database "${name}" không phải sushi_..., không dám xóa.`);
const host = urls[0].hostname;
if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host))
  fail(`database nằm ở ${host}, không phải máy này. Chỉ xóa database trên máy phát triển.`);

const port = envValue('PORT') || '4000';
const backendRunning = await fetch(`http://127.0.0.1:${port}/api/v1/public/restaurant`, {
  signal: AbortSignal.timeout(1500),
})
  .then(() => true)
  .catch(() => false);
if (backendRunning)
  fail(
    `backend đang chạy ở cổng ${port}. Tắt task "2. Chạy web" trước (bấm vào 2 terminal Backend / Frontend ` +
      'rồi nhấn Ctrl+C, hoặc bấm thùng rác), sau đó chạy lại task này.',
  );

const backendDir = resolve('apps/backend');
const storage = resolve(backendDir, envValue('STORAGE_DIR') || 'storage');
if (!storage.startsWith(backendDir + sep))
  fail(`thư mục lưu trữ ${storage} nằm ngoài apps/backend, không dám xóa.`);

console.log(`Chế độ: ${MODES[mode]}`);
console.log(
  mode === 'giu-mon-ban'
    ? `Sẽ xóa trong ${names.join(', ')}: lượt, đơn, bill, tiền, nhân viên, bảng giá, tài khoản nhận tiền, ` +
        'mọi phiên đăng nhập; và ảnh chứng từ (ảnh món giữ lại)'
    : `Sẽ xóa: ${names.join(', ')} và thư mục ${storage}`,
);

if (!process.argv.includes('--dong-y')) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question('\nKHÔNG LẤY LẠI ĐƯỢC. Gõ XOA rồi Enter để xóa, Enter không thì thoát: ');
  rl.close();
  if (answer.trim().toUpperCase() !== 'XOA') {
    console.log('Đã thoát, không xóa gì.');
    process.exit(0);
  }
}

const { default: pg } = await import('pg');
const connect = async (url) => {
  const client = new pg.Client({ connectionString: url.toString() });
  await client
    .connect()
    .catch((error) =>
      fail(
        `không kết nối được PostgreSQL (${error.message}). Kiểm tra PostgreSQL đang chạy và mật khẩu trong .env.`,
      ),
    );
  return client;
};

if (mode === 'giu-mon-ban') {
  await clearKeepingMenuAndTables();
  process.exit(0);
}

/** Xóa dữ liệu nhưng giữ thực đơn, bàn, máy in, tài khoản quản lý (không tạo lại database). */
async function clearKeepingMenuAndTables() {
  // Bảng giữ lại theo database; mọi bảng khác trong schema buffet bị xóa sạch (TRUNCATE, không CASCADE:
  // nếu bảng giữ lại còn trỏ tới bảng bị xóa thì PostgreSQL báo lỗi và không xóa gì).
  const keep = [['mon_an', 'nhom_mon', 'tai_khoan'], ['ban_an', 'may_in', 'tac_nhan_in'], []];
  const [management, operations, finance] = [
    await connect(urls[0]),
    await connect(urls[1]),
    await connect(urls[2]),
  ];
  const truncateOthers = async (client, kept) => {
    const { rows } = await client.query(
      `SELECT format('%I.%I', table_schema, table_name) AS t FROM information_schema.tables
        WHERE table_schema = 'buffet' AND table_type = 'BASE TABLE' AND NOT (table_name = ANY($1)) ORDER BY 1`,
      [kept],
    );
    if (rows.length) await client.query(`TRUNCATE ${rows.map((r) => r.t).join(', ')}`);
    return rows.length;
  };
  try {
    step('1/3 Database quản lý: xóa nhân viên, bảng giá, phiên đăng nhập; giữ thực đơn và tài khoản quản lý');
    await management.query('BEGIN');
    // Món: bỏ dấu "người cập nhật" (có thể là nhân viên sắp bị xóa) và đặt lại tất cả thành còn món.
    await management.query('UPDATE buffet.mon_an SET con_mon = true, nguoi_cap_nhat_id = NULL');
    const m = await truncateOthers(management, keep[0]);
    const staff = await management.query("DELETE FROM buffet.tai_khoan WHERE vai_tro <> 'manager'");
    await management.query('COMMIT');
    console.log(`Đã xóa ${m} bảng và ${staff.rowCount} tài khoản nhân viên.`);

    step('2/3 Database vận hành: xóa lượt, đơn, giao món, thiết bị khách, hàng đợi in; giữ bàn và máy in');
    await operations.query('BEGIN');
    const o = await truncateOthers(operations, keep[1]);
    const printer = await operations.query('SELECT 1 FROM buffet.may_in WHERE dang_hoat_dong LIMIT 1');
    if (!printer.rowCount)
      await operations.query(
        "INSERT INTO buffet.may_in(ma,ten,che_do_ket_noi) VALUES('BEP-01','Máy in bếp (giả lập)','simulation') ON CONFLICT (ma) DO UPDATE SET dang_hoat_dong=true",
      );
    await operations.query('COMMIT');
    console.log(`Đã xóa ${o} bảng.`);

    step('3/3 Database tài chính: xóa bill, khoản thu, hoàn tiền, chứng từ, tài khoản nhận tiền');
    await finance.query('BEGIN');
    const f = await truncateOthers(finance, keep[2]);
    await finance.query('COMMIT');
    console.log(`Đã xóa ${f} bảng.`);

    // Thư mục lưu trữ: giữ ảnh món đang dùng, xóa phần còn lại (ảnh chứng từ chuyển khoản / hoàn tiền).
    const images = new Set(
      (
        await management.query(
          'SELECT khoa_luu_tru_anh AS k FROM buffet.mon_an WHERE khoa_luu_tru_anh IS NOT NULL',
        )
      ).rows.map((r) => r.k),
    );
    let removed = 0;
    if (existsSync(storage))
      for (const entry of readdirSync(storage))
        if (!images.has(entry)) {
          rmSync(resolve(storage, entry), { recursive: true, force: true });
          removed++;
        }
    console.log(`Thư mục lưu trữ: giữ ${images.size} ảnh món, xóa ${removed} tệp khác.`);

    const count = async (client, sql) => (await client.query(sql)).rows[0].n;
    const dishes = await count(management, 'SELECT count(*)::int AS n FROM buffet.mon_an');
    const tables = await count(operations, 'SELECT count(*)::int AS n FROM buffet.ban_an');
    const managers = (await management.query('SELECT ten_dang_nhap FROM buffet.tai_khoan ORDER BY 1')).rows
      .map((r) => r.ten_dang_nhap)
      .join(', ');
    console.log(`
XONG! Còn giữ: ${dishes} món, ${tables} bàn (mã bàn và link QR như cũ), máy in, tài khoản quản lý: ${managers}.
  Đã xóa: nhân viên, bảng giá, tài khoản nhận chuyển khoản, mọi lượt / đơn / bill / tiền, phiên đăng nhập.
  Việc tiếp theo: chạy task "2. Chạy web", đăng nhập quản lý (mật khẩu như cũ), công bố bảng giá
  (Gói & chính sách), tạo tài khoản nhân viên, nhập lại tài khoản nhận chuyển khoản.
  Trình duyệt: F12 > Application > Storage > "Clear site data" cho localhost:3000 để xóa giỏ hàng, tên/SĐT đã nhớ.`);
  } catch (error) {
    for (const client of [management, operations, finance]) await client.query('ROLLBACK').catch(() => {});
    fail(`lỗi khi xóa (${error.message}). Database nào đang làm dở đã được hoàn tác.`);
  } finally {
    await Promise.all([management, operations, finance].map((c) => c.end()));
  }
}

// ---------- 1. Xóa và tạo lại 3 database ----------
step('1/5 Xóa và tạo lại 3 database');
const admin = new URL(urls[0]);
admin.pathname = '/postgres';
const client = await connect(admin);
try {
  for (const name of names) {
    // WITH (FORCE) ngắt các kết nối còn mở (pgAdmin…) rồi mới xóa.
    await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await client.query(`CREATE DATABASE "${name}"`);
    console.log(`Đã tạo lại ${name}`);
  }
} finally {
  await client.end();
}

// ---------- 2. Xóa thư mục lưu trữ ----------
step('2/5 Xóa ảnh món và ảnh chứng từ trong thư mục lưu trữ');
let removed = 0;
if (existsSync(storage))
  for (const entry of readdirSync(storage)) {
    rmSync(resolve(storage, entry), { recursive: true, force: true });
    removed++;
  }
console.log(`Đã xóa ${removed} mục.`);

// ---------- 3. Tạo bảng + tài khoản quản lý ----------
step('3/5 Tạo bảng trong 3 database');
run('npm run db:migrate');
step('4/5 Tạo tài khoản quản lý');
run('npm run bootstrap', { BOOTSTRAP_USERNAME: manager.username, BOOTSTRAP_PASSWORD: manager.password });

// ---------- 4. Thực đơn, bàn, máy in (chế độ cơ bản) ----------
if (mode === 'co-ban') {
  step('5/5 Nhập thực đơn 68 món, tạo 5 bàn và máy in giả lập');
  const management = new pg.Client({ connectionString: urls[0].toString() });
  const operations = new pg.Client({ connectionString: urls[1].toString() });
  await management.connect();
  await operations.connect();
  try {
    await management.query(readFileSync('imports/sushi-menu/02_thuc_don_68_mon.sql', 'utf8'));
    const { rows } = await management.query('SELECT count(*)::int AS n FROM buffet.mon_an');
    console.log(`Thực đơn có ${rows[0].n} món.`);
    for (let i = 1; i <= 5; i++)
      await operations.query('INSERT INTO buffet.ban_an(ma,ten_ban) VALUES($1,$2) ON CONFLICT DO NOTHING', [
        'B0' + i,
        'Bàn ' + i,
      ]);
    // Duyệt đơn cần ít nhất một máy in; chưa có màn tạo máy in nên tạo máy giả lập (phiếu chỉ nằm trong hàng đợi).
    await operations.query(
      "INSERT INTO buffet.may_in(ma,ten,che_do_ket_noi) VALUES('BEP-01','Máy in bếp (giả lập)','simulation') ON CONFLICT DO NOTHING",
    );
    console.log('Đã tạo bàn B01–B05 và máy in giả lập BEP-01.');
  } finally {
    await management.end();
    await operations.end();
  }
  run('node imports/sushi-menu/install-images.mjs');
} else step('5/5 Bỏ qua thực đơn, bàn và máy in (chế độ trống trơn)');

console.log(`
XONG! Dữ liệu đã sạch như mới cài.
  Quản lý: ${manager.username} / ${manager.password}  — chưa có nhân viên, chưa có bảng giá, chưa có tài khoản nhận tiền.
  Việc tiếp theo: chạy task "2. Chạy web", vào http://localhost:3000/quan-ly để tạo tài khoản nhân viên,
  công bố bảng giá (Gói & chính sách) và nhập lại tài khoản nhận chuyển khoản.
  Muốn có sẵn dữ liệu mẫu thì chạy task "3. Tạo dữ liệu mẫu + link QR" (khi web đang chạy).
  Trình duyệt: F12 > Application > Storage > "Clear site data" cho localhost:3000 để xóa giỏ hàng, tên/SĐT đã nhớ.`);
