/**
 * GHI CHÚ ĐỌC MÃ — scripts/bootstrap.ts
 * Vai trò: Tạo tài khoản quản lý đầu tiên.
 * Luồng: Đọc username/password từ môi trường → khóa quản trị tài khoản → yêu cầu bảng tài khoản rỗng → băm mật khẩu và tạo manager.
 * Lưu ý: Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích.
 */
import { connectDatabases, one } from '../src/repositories/database.js';
import { hashPassword } from '../src/utils/security.js';
const db = connectDatabases();
try {
  const username = process.env.BOOTSTRAP_USERNAME,
    password = process.env.BOOTSTRAP_PASSWORD;
  if (!username || !/^[a-z0-9_.-]{3,80}$/.test(username) || !password || password.length < 12)
    throw new Error('Set BOOTSTRAP_USERNAME and BOOTSTRAP_PASSWORD (minimum 12 characters)');
  await db.management.transaction(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(hashtextextended('account-administration',0))");
    if (await one(c, 'SELECT ma_id FROM buffet.tai_khoan LIMIT 1'))
      throw new Error('Bootstrap is only allowed on an empty account table');
    await c.query(
      "INSERT INTO buffet.tai_khoan(ten_dang_nhap,ten_hien_thi,mat_khau_hash,vai_tro) VALUES($1,'Quản lý ban đầu',$2,'manager')",
      [username, await hashPassword(password)],
    );
  });
  console.log('Manager created; password not printed.');
} finally {
  await Promise.all(Object.values(db).map((c) => c.close()));
}
