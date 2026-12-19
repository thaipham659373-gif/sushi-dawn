/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/ui-management.repository.ts
 * Vai trò: Các câu SQL phục vụ cấu hình và báo cáo quản lý cho UI.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: findPhienBanChinhSachForPolicyDetail, listMucGiaChinhSachForPolicyDetail, listKhuyenMaiChinhSachForPolicyDetail, findPhienBanChinhSachForCC01, listMucGiaChinhSachForCC01 (và các hàm bên dưới).
 */
import type { Connection } from '../models/database.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function findPhienBanChinhSachForPolicyDetail(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(connection, 'SELECT * FROM buffet.phien_ban_chinh_sach WHERE ma_id=$1', values);
}

export function listMucGiaChinhSachForPolicyDetail(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.muc_gia_chinh_sach WHERE phien_ban_chinh_sach_id=$1 ORDER BY loai_muc_gia,thoi_luong_phut,nhom_tuoi',
    values,
  );
}

export function listKhuyenMaiChinhSachForPolicyDetail(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    'SELECT * FROM buffet.khuyen_mai_chinh_sach WHERE phien_ban_chinh_sach_id=$1 ORDER BY khuyen_mai_bat_dau_luc',
    values,
  );
}

export function findPhienBanChinhSachForCC01(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT * FROM buffet.phien_ban_chinh_sach WHERE trang_thai='published' AND hieu_luc_tu_luc<=now() ORDER BY hieu_luc_tu_luc DESC LIMIT 1",
    values,
  );
}

export function listMucGiaChinhSachForCC01(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "SELECT loai_muc_gia,thoi_luong_phut,nhom_tuoi,so_tien_vnd FROM buffet.muc_gia_chinh_sach WHERE phien_ban_chinh_sach_id=$1 AND loai_muc_gia='package' ORDER BY thoi_luong_phut,nhom_tuoi",
    values,
  );
}

export function listKhuyenMaiChinhSachForCC01(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT ten,khuyen_mai_bat_dau_luc,khuyen_mai_ket_thuc_luc,so_nguoi_toi_thieu,so_ve_mien FROM buffet.khuyen_mai_chinh_sach WHERE phien_ban_chinh_sach_id=$1',
    values,
  );
}

export function listMonAnForUiManagement(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `SELECT d.*,g.ten AS group_name FROM buffet.mon_an d JOIN buffet.nhom_mon g ON g.ma_id=d.nhom_mon_id WHERE ($1::boolean=false OR (d.dang_hoat_dong AND g.dang_hoat_dong)) AND ($2::text IS NULL OR d.ten ILIKE $2) AND ($3::uuid IS NULL OR d.nhom_mon_id=$3) AND ($4::boolean IS NULL OR d.dang_hoat_dong=$4) AND ($5::boolean IS NULL OR d.con_mon=$5) ORDER BY d.thu_tu_hien_thi,d.ten,d.ma_id LIMIT $6 OFFSET $7`,
    values,
  );
}

export function listNhomMonForQL11(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.nhom_mon WHERE ($1::boolean IS NULL OR dang_hoat_dong=$1) AND ($2::text IS NULL OR ten ILIKE $2) ORDER BY thu_tu_hien_thi,ma_id LIMIT $3 OFFSET $4',
    values,
  );
}

export function findNhomMonForUpdateForQL13(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.nhom_mon WHERE ma_id=$1 FOR UPDATE', values);
}

export function updateNhomMonForQL13(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'UPDATE buffet.nhom_mon SET ten=$2,thu_tu_hien_thi=$3,dang_hoat_dong=$4,cap_nhat_luc=clock_timestamp() WHERE ma_id=$1 RETURNING *',
    values,
  );
}

export function findMonAnForQL16(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.mon_an WHERE ma_id=$1', values);
}

export function findMonAnForUpdateForQL17(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.mon_an WHERE ma_id=$1 FOR UPDATE', values);
}

export function findNhomMonForQL17(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id FROM buffet.nhom_mon WHERE ma_id=$1 AND dang_hoat_dong',
    values,
  );
}

export function updateMonAnForQL17(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'UPDATE buffet.mon_an SET nhom_mon_id=$2,ten=$3,mo_ta=$4,quy_cach_phan=$5,thu_tu_hien_thi=$6,dang_hoat_dong=$7,phien_ban_noi_dung=phien_ban_noi_dung+1,nguoi_cap_nhat_id=$8,cap_nhat_luc=clock_timestamp() WHERE ma_id=$1 RETURNING *',
    values,
  );
}

export function listPhienBanChinhSachForQL20(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.phien_ban_chinh_sach WHERE ($1::text IS NULL OR trang_thai=$1) ORDER BY hieu_luc_tu_luc DESC,ma_id LIMIT $2 OFFSET $3',
    values,
  );
}

export function findPhienBanChinhSachForUpdateForQL23(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    'SELECT * FROM buffet.phien_ban_chinh_sach WHERE ma_id=$1 FOR UPDATE',
    values,
  );
}

export function updatePhienBanChinhSachForQL23(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.phien_ban_chinh_sach SET ten=$2,tuoi_tre_em_duoi_muc=$3,phan_tram_gia_tre_em=$4 WHERE ma_id=$1',
    values,
  );
}

export function deleteMucGiaChinhSachForQL23(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'DELETE FROM buffet.muc_gia_chinh_sach WHERE phien_ban_chinh_sach_id=$1',
    values,
  );
}

export function insertMucGiaChinhSachForQL23(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'INSERT INTO buffet.muc_gia_chinh_sach(phien_ban_chinh_sach_id,loai_muc_gia,thoi_luong_phut,nhom_tuoi,so_tien_vnd) VALUES($1,$2,$3,$4,$5)',
    values,
  );
}

export function deleteKhuyenMaiChinhSachForQL23(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'DELETE FROM buffet.khuyen_mai_chinh_sach WHERE phien_ban_chinh_sach_id=$1',
    values,
  );
}

export function insertKhuyenMaiChinhSachForQL23(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'INSERT INTO buffet.khuyen_mai_chinh_sach(phien_ban_chinh_sach_id,ten,khuyen_mai_bat_dau_luc,khuyen_mai_ket_thuc_luc) VALUES($1,$2,$3,$4)',
    values,
  );
}

export function updatePhienBanChinhSachForQL24(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "UPDATE buffet.phien_ban_chinh_sach SET trang_thai='published',cong_bo_luc=clock_timestamp(),hieu_luc_tu_luc=$2 WHERE ma_id=$1 RETURNING *",
    values,
  );
}

export function findTaiKhoanNhanTienForQL25(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT * FROM buffet.tai_khoan_nhan_tien WHERE dang_hoat_dong ORDER BY tao_luc DESC LIMIT 1',
    values,
  );
}

export function lockDatabaseForQL26(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "SELECT pg_advisory_xact_lock(hashtextextended('bank-config',0))",
    values,
  );
}

export function findTaiKhoanNhanTienForUpdateForQL26(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    'SELECT * FROM buffet.tai_khoan_nhan_tien WHERE dang_hoat_dong ORDER BY tao_luc DESC LIMIT 1 FOR UPDATE',
    values,
  );
}

export function updateTaiKhoanNhanTienForQL26(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.tai_khoan_nhan_tien SET dang_hoat_dong=false WHERE dang_hoat_dong',
    values,
  );
}

export function insertTaiKhoanNhanTienForQL26(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'INSERT INTO buffet.tai_khoan_nhan_tien(ten_ngan_hang,so_tai_khoan,chu_tai_khoan,ma_bin_ngan_hang) VALUES($1,$2,$3,$4) ON CONFLICT(ten_ngan_hang,so_tai_khoan) DO UPDATE SET chu_tai_khoan=excluded.chu_tai_khoan,ma_bin_ngan_hang=excluded.ma_bin_ngan_hang,dang_hoat_dong=true RETURNING *',
    values,
  );
}

export function listTaiKhoanForQL27(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "SELECT ma_id,ten_dang_nhap,ten_hien_thi,vai_tro,dang_hoat_dong,tao_luc,cap_nhat_luc FROM buffet.tai_khoan WHERE vai_tro='staff' AND ($1::boolean IS NULL OR dang_hoat_dong=$1) AND ($2::text IS NULL OR ten_hien_thi ILIKE $2 OR ten_dang_nhap ILIKE $2) ORDER BY tao_luc,ma_id LIMIT $3 OFFSET $4",
    values,
  );
}

export function findTaiKhoanForUpdateForQL29(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT ma_id,ten_dang_nhap,ten_hien_thi,vai_tro,dang_hoat_dong,tao_luc,cap_nhat_luc FROM buffet.tai_khoan WHERE ma_id=$1 AND vai_tro='staff' FOR UPDATE",
    values,
  );
}

export function updateTaiKhoanForQL29(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.tai_khoan SET ten_hien_thi=$2,dang_hoat_dong=$3,khoa_luc=CASE WHEN $3 THEN NULL ELSE clock_timestamp() END,cap_nhat_luc=clock_timestamp() WHERE ma_id=$1',
    values,
  );
}

export function updatePhienDangNhapForQL29(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.phien_dang_nhap SET thu_hoi_luc=clock_timestamp() WHERE tai_khoan_id=$1 AND thu_hoi_luc IS NULL',
    values,
  );
}

export function findTaiKhoanForQL30(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT ma_id FROM buffet.tai_khoan WHERE ma_id=$1 AND vai_tro='staff'",
    values,
  );
}

export function listHoaDonForQL07(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT ma_id,luot_buffet_id,ma_hoa_don,trang_thai,tong_tien_phai_thu_vnd,thu_du_luc,tao_luc FROM buffet.hoa_don WHERE ($1::text IS NULL OR trang_thai=$1) AND ($2::text IS NULL OR ma_hoa_don ILIKE $2) AND ($5::timestamptz IS NULL OR COALESCE(thu_du_luc,chot_bill_luc,tao_luc)>=$5) AND ($6::timestamptz IS NULL OR COALESCE(thu_du_luc,chot_bill_luc,tao_luc)<$6) ORDER BY tao_luc DESC,ma_id LIMIT $3 OFFSET $4',
    values,
  );
}

export function findHoaDonForQL08(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT luot_buffet_id FROM buffet.hoa_don WHERE ma_id=$1', values);
}

export function listKhoanHoanTienForQL08(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.khoan_hoan_tien WHERE hoa_don_id=$1 ORDER BY ghi_nhan_luc',
    values,
  );
}

export function listHieuChinhKhoanThanhToanForQL08(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.hieu_chinh_khoan_thanh_toan WHERE hoa_don_id=$1 ORDER BY ghi_nhan_luc',
    values,
  );
}
