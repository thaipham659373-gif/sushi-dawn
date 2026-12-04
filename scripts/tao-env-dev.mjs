// Tạo file .env cho máy phát triển từ .env.example:
// - 3 đường kết nối database dùng tài khoản postgres với mật khẩu bạn truyền vào
// - sinh ngẫu nhiên RECEIPT_ENCRYPTION_KEY và TABLE_QR_SECRET (64 ký tự hex)
// - dùng khóa test của Cloudflare Turnstile (luôn qua, chỉ dành cho phát triển)
// - tạo apps/frontend/.env.local từ .env.example của frontend
// Cách dùng (ở thư mục my-system):  node scripts/tao-env-dev.mjs <mật khẩu postgres>
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

const password = process.argv[2];
if (!password || password.startsWith('--')) {
  console.error('Cách dùng: node scripts/tao-env-dev.mjs <mật khẩu postgres>');
  process.exit(1);
}
if (existsSync('.env') && !process.argv.includes('--ghi-de')) {
  console.error('Đã có file .env. Muốn tạo lại thì thêm --ghi-de (link QR in từ trước sẽ không dùng được nữa).');
  process.exit(1);
}

let text = readFileSync('.env.example', 'utf8');
const set = (key, value) => {
  const line = new RegExp(`^${key}=.*$`, 'm');
  text = line.test(text) ? text.replace(line, () => `${key}=${value}`) : `${text.trimEnd()}\n${key}=${value}\n`;
};

const user = `postgres:${encodeURIComponent(password)}`;
set('POSTGRES_PASSWORD', password);
set('MANAGEMENT_DATABASE_URL', `postgresql://${user}@localhost:5432/sushi_management`);
set('OPERATIONS_DATABASE_URL', `postgresql://${user}@localhost:5432/sushi_operations`);
set('FINANCE_DATABASE_URL', `postgresql://${user}@localhost:5432/sushi_finance`);
set('RECEIPT_ENCRYPTION_KEY', randomBytes(32).toString('hex'));
set('TABLE_QR_SECRET', randomBytes(32).toString('hex'));
set('TURNSTILE_SECRET_KEY', '1x0000000000000000000000000000000AA');
writeFileSync('.env', text);
console.log('Đã tạo .env');

if (!existsSync('apps/frontend/.env.local')) {
  copyFileSync('apps/frontend/.env.example', 'apps/frontend/.env.local');
  console.log('Đã tạo apps/frontend/.env.local');
}
