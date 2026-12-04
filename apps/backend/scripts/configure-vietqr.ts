import { connectDatabases } from '../src/repositories/database.js';
const accountNumber = process.env.VIETQR_ACCOUNT_NUMBER?.trim();
const accountHolder = process.env.VIETQR_ACCOUNT_HOLDER?.trim();
if (!accountNumber || !/^\d{6,30}$/.test(accountNumber) || !accountHolder) {
  throw new Error('Set VIETQR_ACCOUNT_NUMBER and VIETQR_ACCOUNT_HOLDER');
}
const db = connectDatabases();
try {
  const row = await db.finance.transaction(
    async (c) =>
      (
        await c.query(
          'INSERT INTO buffet.tai_khoan_nhan_tien(ten_ngan_hang,so_tai_khoan,chu_tai_khoan,dang_hoat_dong) VALUES($1,$2,$3,true) ON CONFLICT(ten_ngan_hang,so_tai_khoan) DO UPDATE SET chu_tai_khoan=EXCLUDED.chu_tai_khoan,dang_hoat_dong=true RETURNING ma_id',
          ['Vietcombank', accountNumber, accountHolder],
        )
      ).rows[0],
  );
  console.log(
    JSON.stringify({
      configured: !!row,
      bank: 'Vietcombank',
    }),
  );
} finally {
  await Promise.all(Object.values(db).map((c) => c.close()));
}
