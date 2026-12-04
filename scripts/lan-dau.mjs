// Chuẩn bị máy phát triển lần đầu, chạy lại nhiều lần vẫn an toàn:
//   1. npm install      2. tạo .env (nếu chưa có)      3. tạo bảng (migrate)
//   4. tạo tài khoản quản lý      5. nhập thực đơn 68 món      6. chép ảnh món
// Dùng: node scripts/lan-dau.mjs <mật khẩu postgres>
// Trong VS Code: Terminal > Run Task... > "1. Cài lần đầu" (VS Code hỏi mật khẩu).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const password = process.argv[2];
const manager = { username: 'quanly', password: 'quanly-mat-khau-dev' };

const step = (text) => console.log(`\n=== ${text}`);
function run(command, env = {}, allowFail = false) {
  const result = spawnSync(command, { shell: true, stdio: 'inherit', env: { ...process.env, ...env } });
  if (result.status !== 0 && !allowFail) {
    console.error(`\nLỖI khi chạy: ${command}\nĐọc thông báo phía trên, hoặc chụp màn hình gửi người hỗ trợ.`);
    process.exit(1);
  }
  return result.status === 0;
}

if (Number(process.versions.node.split('.')[0]) < 22) {
  console.error(`Cần Node.js 22 trở lên, máy đang có ${process.version}.`);
  process.exit(1);
}

step('1/6 Cài thư viện (npm install) — lần đầu mất vài phút');
run('npm install --no-audit --no-fund');

step('2/6 Tạo file .env');
if (existsSync('.env')) console.log('Đã có .env, giữ nguyên.');
else {
  if (!password) {
    console.error('Chưa có .env: chạy lại kèm mật khẩu postgres, ví dụ  node scripts/lan-dau.mjs 2108');
    process.exit(1);
  }
  run(`node scripts/tao-env-dev.mjs "${password}"`);
}

step('3/6 Tạo bảng trong 3 database');
run('npm run db:migrate');

step('4/6 Tạo tài khoản quản lý');
const created = run(
  'npm run bootstrap',
  { BOOTSTRAP_USERNAME: manager.username, BOOTSTRAP_PASSWORD: manager.password },
  true,
);
console.log(
  created
    ? `Đã tạo tài khoản quản lý: ${manager.username} / ${manager.password}`
    : 'Database đã có tài khoản từ trước nên bỏ qua bước này (thông báo lỗi phía trên là bình thường).',
);

step('5/6 Nhập thực đơn 68 món');
const envText = readFileSync('.env', 'utf8');
const url = envText.match(/^MANAGEMENT_DATABASE_URL=(.*)$/m)?.[1]?.trim();
const { default: pg } = await import('pg');
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query(readFileSync('imports/sushi-menu/02_thuc_don_68_mon.sql', 'utf8'));
  const { rows } = await client.query('SELECT count(*)::int AS n FROM buffet.mon_an');
  console.log(`Thực đơn hiện có ${rows[0].n} món (món đã có thì không ghi đè).`);
} finally {
  await client.end();
}

step('6/6 Chép ảnh món vào thư mục lưu trữ');
run('node imports/sushi-menu/install-images.mjs');

console.log(`
XONG! Bước tiếp theo trong VS Code (Terminal > Run Task...):
  "2. Chạy web (backend + frontend)"  rồi đợi 2 cửa sổ báo sẵn sàng
  "3. Tạo dữ liệu mẫu + link QR"     rồi mở link bàn B01 trên trình duyệt
Đăng nhập quản lý: ${manager.username} / ${manager.password}   (chỉ dùng trên máy này)`);
