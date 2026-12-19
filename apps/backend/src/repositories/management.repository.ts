/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/management.repository.ts
 * Vai trò: Các câu SQL phục vụ tài khoản, phiên đăng nhập, nhóm món, món và chính sách.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: findTaiKhoanForLogin, insertPhienDangNhapForLogin, findTaiKhoanForMe, updatePhienDangNhapForLogout, listTaiKhoanForAccounts (và các hàm bên dưới).
 */
import type { Account } from '../models/account.js';
import type { Connection } from '../models/database.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function findTaiKhoanForLogin(connection: Connection, values: unknown[] = []) {
  return one<Account>(
    connection,
    'SELECT * FROM buffet.tai_khoan WHERE ten_dang_nhap=$1 AND dang_hoat_dong',
    values,
  );
}

export function insertPhienDangNhapForLogin(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "INSERT INTO buffet.phien_dang_nhap(tai_khoan_id,ma_bam_token,het_han_luc) VALUES($1,$2,now()+($3*interval '1 hour'))",
    values,
  );
}

export function findTaiKhoanForMe(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id,ten_dang_nhap,ten_hien_thi,vai_tro FROM buffet.tai_khoan WHERE ma_id=$1',
    values,
  );
}

export function updatePhienDangNhapForLogout(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.phien_dang_nhap SET thu_hoi_luc=now() WHERE ma_id=$1',
    values,
  );
}

export function listTaiKhoanForAccounts(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT ma_id,ten_dang_nhap,ten_hien_thi,vai_tro,dang_hoat_dong,tao_luc FROM buffet.tai_khoan ORDER BY tao_luc DESC LIMIT $1 OFFSET $2',
    values,
  );
}

export function listNhomMonForGroups(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.nhom_mon ORDER BY thu_tu_hien_thi,ten LIMIT $1 OFFSET $2',
    values,
  );
}

export function listMonAnForDishes(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.mon_an ORDER BY thu_tu_hien_thi,ten LIMIT $1 OFFSET $2',
    values,
  );
}

export function listMonAnForMenu(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `SELECT d.ma_id,d.ten,d.mo_ta,d.quy_cach_phan,d.don_vi_phan,d.phien_ban_noi_dung,d.con_mon,d.khoa_luu_tru_anh,g.ten AS group_name FROM buffet.mon_an d JOIN buffet.nhom_mon g ON g.ma_id=d.nhom_mon_id WHERE d.dang_hoat_dong AND g.dang_hoat_dong ORDER BY g.thu_tu_hien_thi,d.thu_tu_hien_thi,d.ten LIMIT $1 OFFSET $2`,
    values,
  );
}

export function listPhienBanChinhSachForPolicies(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.phien_ban_chinh_sach ORDER BY hieu_luc_tu_luc DESC LIMIT $1 OFFSET $2',
    values,
  );
}

export function insertTaiKhoanForCreateAccount(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    `INSERT INTO buffet.tai_khoan(ten_dang_nhap,ten_hien_thi,mat_khau_hash,vai_tro,nguoi_tao_id) VALUES($1,$2,$3,$4,$5) RETURNING ma_id,ten_dang_nhap,ten_hien_thi,vai_tro,dang_hoat_dong`,
    values,
  );
}

export function lockDatabaseForAccountStatus(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "SELECT pg_advisory_xact_lock(hashtextextended('account-administration',0))",
    values,
  );
}

export function findTaiKhoanForUpdateForAccountStatus(
  connection: Connection,
  values: unknown[] = [],
) {
  return one<Account>(
    connection,
    'SELECT * FROM buffet.tai_khoan WHERE ma_id=$1 FOR UPDATE',
    values,
  );
}

export function findTaiKhoanForAccountStatus(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT count(*)::int AS n FROM buffet.tai_khoan WHERE vai_tro='manager' AND dang_hoat_dong",
    values,
  );
}

export function updateTaiKhoanForAccountStatus(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.tai_khoan SET dang_hoat_dong=$2,khoa_luc=CASE WHEN $2 THEN NULL ELSE now() END,cap_nhat_luc=now() WHERE ma_id=$1',
    values,
  );
}

export function updateTaiKhoanForAccountStatus2(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.tai_khoan SET mat_khau_hash=$2,cap_nhat_luc=now() WHERE ma_id=$1',
    values,
  );
}

export function updatePhienDangNhapForAccountStatus(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    'UPDATE buffet.phien_dang_nhap SET thu_hoi_luc=now() WHERE tai_khoan_id=$1 AND thu_hoi_luc IS NULL',
    values,
  );
}

export function insertNhomMonForCreateGroup(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'INSERT INTO buffet.nhom_mon(ten,thu_tu_hien_thi,dang_hoat_dong) VALUES($1,$2,$3) RETURNING *',
    values,
  );
}

export function updateNhomMonForUpdateGroup(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'UPDATE buffet.nhom_mon SET ten=$2,thu_tu_hien_thi=$3,dang_hoat_dong=$4,cap_nhat_luc=now() WHERE ma_id=$1 RETURNING *',
    values,
  );
}

export function findNhomMonForCreateDish(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id FROM buffet.nhom_mon WHERE ma_id=$1 AND dang_hoat_dong FOR SHARE',
    values,
  );
}

export function insertMonAnForCreateDish(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    `INSERT INTO buffet.mon_an(nhom_mon_id,ten,mo_ta,quy_cach_phan,khoa_luu_tru_anh,thu_tu_hien_thi,dang_hoat_dong,nguoi_cap_nhat_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    values,
  );
}

export function updateMonAnForCreateDish(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    `UPDATE buffet.mon_an SET nhom_mon_id=$1,ten=$2,mo_ta=$3,quy_cach_phan=$4,khoa_luu_tru_anh=$5,thu_tu_hien_thi=$6,dang_hoat_dong=$7,nguoi_cap_nhat_id=$8,phien_ban_noi_dung=phien_ban_noi_dung+1,cap_nhat_luc=now() WHERE ma_id=$9 RETURNING *`,
    values,
  );
}

export function updateMonAnForAvailability(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'UPDATE buffet.mon_an SET con_mon=$2,nguoi_cap_nhat_id=$3,cap_nhat_luc=now(),cap_nhat_con_mon_luc=clock_timestamp() WHERE ma_id=$1 AND dang_hoat_dong RETURNING ma_id,con_mon',
    values,
  );
}

export function insertPhienBanChinhSachForCreatePolicy(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    `INSERT INTO buffet.phien_ban_chinh_sach(ma_phien_ban,ten,hieu_luc_tu_luc,tuoi_tre_em_duoi_muc,phan_tram_gia_tre_em,nguoi_tao_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
    values,
  );
}

export function insertMucGiaChinhSachForCreatePolicy(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    'INSERT INTO buffet.muc_gia_chinh_sach(phien_ban_chinh_sach_id,loai_muc_gia,thoi_luong_phut,nhom_tuoi,so_tien_vnd) VALUES($1,$2,$3,$4,$5)',
    values,
  );
}

export function insertKhuyenMaiChinhSachForCreatePolicy(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    'INSERT INTO buffet.khuyen_mai_chinh_sach(phien_ban_chinh_sach_id,ten,khuyen_mai_bat_dau_luc,khuyen_mai_ket_thuc_luc) VALUES($1,$2,$3,$4)',
    values,
  );
}

export function updatePhienBanChinhSachForPublishPolicy(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    "UPDATE buffet.phien_ban_chinh_sach SET trang_thai='published',cong_bo_luc=now() WHERE ma_id=$1 AND trang_thai='draft' RETURNING *",
    values,
  );
}
