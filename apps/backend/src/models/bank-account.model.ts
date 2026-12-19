// =============================================================================
// MODEL · Tài khoản nhận chuyển khoản (VietQR).
// Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View.
// =============================================================================
import { check } from '../utils/errors.js';
import { etag } from '../utils/etag.js';
import { schemas } from '../validators/schemas.js';
import { one } from './db.js';
import type { Context, UIContext } from './shared/context.js';
import { match, receipt } from './shared/context.js';

/** Danh sách tài khoản nhận tiền (API cũ). (thao tác 'banks') */
export async function list(x: Context): Promise<any> {
  const { db } = x,
    f = db.finance;
  return (
    await f.query(
      'SELECT * FROM buffet.tai_khoan_nhan_tien WHERE dang_hoat_dong ORDER BY tao_luc LIMIT $1 OFFSET $2',
      [x.query.limit, x.query.offset],
    )
  ).rows;
}

/** Thêm tài khoản nhận tiền (API cũ). (thao tác 'createBank') */
export async function create(x: Context): Promise<any> {
  const { db, body: b } = x,
    f = db.finance;
  return f.transaction((c) =>
    receipt(c, x, 'createBank', () =>
      one(
        c,
        'INSERT INTO buffet.tai_khoan_nhan_tien(ten_ngan_hang,so_tai_khoan,chu_tai_khoan) VALUES($1,$2,$3) RETURNING *',
        [b.bankName, b.accountNumber, b.accountHolder],
      ),
    ),
  );
}

/** QL25 · Tài khoản nhận chuyển khoản hiện hành. */
export async function current(x: UIContext): Promise<any> {
  const { db } = x;
  const bank = await one(
    db.finance,
    'SELECT * FROM buffet.tai_khoan_nhan_tien WHERE dang_hoat_dong ORDER BY tao_luc DESC LIMIT 1',
  );
  return { bankAccount: bank ?? null, etag: bank ? etag(bank) : null };
}

/** QL26 · Lưu tài khoản nhận chuyển khoản. */
export async function save(x: UIContext): Promise<any> {
  const { db, body: b } = x;
  return db.finance.transaction((c) =>
    receipt(c, x, 'ui:QL26', async () => {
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
}
