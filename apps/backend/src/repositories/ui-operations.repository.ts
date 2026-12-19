/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/ui-operations.repository.ts
 * Vai trò: Các câu SQL phục vụ bàn/đơn/khách/yêu cầu hỗ trợ cho UI.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: findLuotBuffetForCC02, listLuotBuffetForQL32, findBanAnForQL31, findHoaDonForKH02, findBanAnForKH02 (và các hàm bên dưới).
 */
import type { Connection } from '../models/database.js';
import type { Order } from '../models/order.js';
import type { Visit } from '../models/visit.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function findLuotBuffetForCC02(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT t.ma_id,t.ma,t.ten_ban,EXISTS(SELECT 1 FROM buffet.luot_buffet v WHERE v.ban_an_id=t.ma_id AND v.trang_thai='open') AS is_open FROM buffet.ban_an t WHERE t.ma=$1 AND t.dang_hoat_dong",
    values,
  );
}

export function listLuotBuffetForQL32(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "SELECT t.ma_id,t.ma,t.ten_ban AS name,t.dang_hoat_dong,EXISTS(SELECT 1 FROM buffet.luot_buffet v WHERE v.ban_an_id=t.ma_id AND v.trang_thai='open') AS has_open_visit FROM buffet.ban_an t ORDER BY t.ma,t.ma_id LIMIT $1 OFFSET $2",
    values,
  );
}

export function findBanAnForQL31(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id,ma FROM buffet.ban_an WHERE ma_id=$1 AND dang_hoat_dong',
    values,
  );
}

export function findHoaDonForKH02(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT trang_thai FROM buffet.hoa_don WHERE luot_buffet_id=$1', values);
}

export function findBanAnForKH02(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT ma_id, ma, ten_ban FROM buffet.ban_an WHERE ma_id=$1', values);
}

export function findPhienThietBiForKH02(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id,ten_khach,so_dien_thoai FROM buffet.phien_thiet_bi WHERE ma_id=$1',
    values,
  );
}

export function listDonGoiMonForNV01(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `SELECT t.*,v.ma_id AS visit_id,v.han_goi_mon,
 (SELECT count(*)::int FROM buffet.don_goi_mon d WHERE d.luot_buffet_id=v.ma_id AND d.trang_thai='pending') AS pending_orders,
 (SELECT count(*)::int FROM buffet.yeu_cau_ho_tro h WHERE h.luot_buffet_id=v.ma_id AND h.trang_thai IN ('pending','accepted')) AS assistance_requests,
 (SELECT count(*)::int FROM buffet.yeu_cau_thanh_toan p WHERE p.luot_buffet_id=v.ma_id AND p.trang_thai='open') AS payment_requests,
 v.so_phut_goi_hien_tai,v.mo_luc,
 (SELECT count(*)::int FROM buffet.ve_khach k WHERE k.luot_buffet_id=v.ma_id AND k.huy_hieu_luc IS NULL) AS participants,
 (SELECT count(*)::int FROM buffet.ve_khach k WHERE k.luot_buffet_id=v.ma_id AND k.huy_hieu_luc IS NULL AND k.roi_di_luc IS NULL) AS remaining_guests,
 (SELECT count(*)::int FROM buffet.phien_thiet_bi d WHERE d.luot_buffet_id=v.ma_id AND d.thu_hoi_luc IS NULL) AS device_count
 FROM buffet.ban_an t LEFT JOIN buffet.luot_buffet v ON v.ban_an_id=t.ma_id AND v.trang_thai='open' WHERE ($1::text IS NULL OR t.ma ILIKE $1 OR t.ten_ban ILIKE $1) ORDER BY t.ma LIMIT $2 OFFSET $3`,
    values,
  );
}

export function listDonGoiMonForNV012(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "SELECT ma_id FROM buffet.don_goi_mon WHERE luot_buffet_id=$1 AND trang_thai='approved'",
    values,
  );
}

export function findBanAnForNV02(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.ban_an WHERE ma_id=$1', values);
}

export function findLuotBuffetForNV02(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT ma_id FROM buffet.luot_buffet WHERE ban_an_id=$1 AND trang_thai='open'",
    values,
  );
}

export function findLuotBuffetForNV04(connection: Connection, values: unknown[] = []) {
  return one<Visit>(connection, 'SELECT * FROM buffet.luot_buffet WHERE ma_id=$1', values);
}

export function listVeKhachForNV04(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1 ORDER BY so_ve',
    values,
  );
}

export function listThayDoiThoiGianForNV04(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.thay_doi_thoi_gian WHERE luot_buffet_id=$1 ORDER BY xac_nhan_luc',
    values,
  );
}

export function listHieuChinhPhiVeForNV04(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT ch.*,COALESCE((SELECT so_tien_sau_vnd FROM buffet.hieu_chinh_phi_ve e WHERE e.phi_thoi_gian_ve_id=ch.ma_id ORDER BY lan_hieu_chinh DESC LIMIT 1),ch.so_tien_vnd) AS effective_amount_vnd FROM buffet.phi_thoi_gian_ve ch WHERE luot_buffet_id=$1 ORDER BY tao_luc',
    values,
  );
}

export function listVeKhachForUpdateForNV06(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT ma_id FROM buffet.ve_khach WHERE luot_buffet_id=$1 AND nhom_tuoi=$2 AND roi_di_luc IS NULL AND huy_hieu_luc IS NULL ORDER BY so_ve FOR UPDATE',
    values,
  );
}

export function updateVeKhachForNV06(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.ve_khach SET roi_di_luc=clock_timestamp() WHERE ma_id=ANY($1::uuid[])',
    values,
  );
}

export function findVeKhachForUpdateForNV07(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT * FROM buffet.ve_khach WHERE ma_id=$1 AND luot_buffet_id=$2 FOR UPDATE',
    values,
  );
}

export function insertHieuChinhSoKhachForNV07(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'INSERT INTO buffet.hieu_chinh_so_khach(luot_buffet_id,ve_khach_id,ten_truong_du_lieu,gia_tri_truoc_json,gia_tri_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7)',
    values,
  );
}

export function updateVeKhachForNV07(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.ve_khach SET nhom_tuoi=$2,tien_ve_ban_dau_vnd=$3 WHERE ma_id=$1',
    values,
  );
}

export function listPhiThoiGianVeForUpdateForNV07(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT ch.*,tc.so_phut_them FROM buffet.phi_thoi_gian_ve ch JOIN buffet.thay_doi_thoi_gian tc ON tc.ma_id=ch.thay_doi_thoi_gian_id WHERE ch.ve_khach_id=$1 FOR UPDATE OF ch',
    values,
  );
}

export function findHieuChinhPhiVeForNV07(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT * FROM buffet.hieu_chinh_phi_ve WHERE phi_thoi_gian_ve_id=$1 ORDER BY lan_hieu_chinh DESC LIMIT 1',
    values,
  );
}

export function insertHieuChinhPhiVeForNV07(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'INSERT INTO buffet.hieu_chinh_phi_ve(phi_thoi_gian_ve_id,lan_hieu_chinh,so_tien_truoc_vnd,so_tien_sau_vnd,chi_tiet_truoc_json,chi_tiet_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
    values,
  );
}

export function listVeKhachForUiOperations(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1 AND roi_di_luc IS NULL AND huy_hieu_luc IS NULL ORDER BY so_ve',
    values,
  );
}

export function findThayDoiThoiGianForUiOperations(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id FROM buffet.thay_doi_thoi_gian WHERE luot_buffet_id=$1 LIMIT 1',
    values,
  );
}

export function findPhiThoiGianVeForNV11(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.phi_thoi_gian_ve WHERE ma_id=$1', values);
}

export function findPhiThoiGianVeForUpdateForNV11(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.phi_thoi_gian_ve WHERE ma_id=$1 FOR UPDATE', values);
}

export function findVeKhachForNV11(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.ve_khach WHERE ma_id=$1', values);
}

export function findThayDoiThoiGianForNV11(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.thay_doi_thoi_gian WHERE ma_id=$1', values);
}

export function insertHieuChinhPhiVeForNV11(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'INSERT INTO buffet.hieu_chinh_phi_ve(phi_thoi_gian_ve_id,lan_hieu_chinh,so_tien_truoc_vnd,so_tien_sau_vnd,chi_tiet_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',
    values,
  );
}

export function listDonGoiMonForNV13(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `SELECT d.ma_id,d.ten_khach,d.so_dien_thoai,
      d.tham_gia_luc AS joined_at,d.truy_cap_gan_nhat_luc AS last_seen_at,d.thu_hoi_luc,d.ly_do_thu_hoi AS revoke_reason,
      d.sua_thong_tin_luc,d.nguoi_sua_thong_tin_id,
      (SELECT count(*)::int FROM buffet.don_goi_mon m WHERE m.phien_thiet_bi_tao_id=d.ma_id) AS order_count
      FROM buffet.phien_thiet_bi d WHERE d.luot_buffet_id=$1 ORDER BY (d.thu_hoi_luc IS NOT NULL), d.tham_gia_luc,d.ma_id`,
    values,
  );
}

export function findPhienThietBiForNV49(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT luot_buffet_id FROM buffet.phien_thiet_bi WHERE ma_id=$1', values);
}

export function updatePhienThietBiForNV49(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    `UPDATE buffet.phien_thiet_bi SET ten_khach=COALESCE($2,ten_khach),
        so_dien_thoai=COALESCE($3,so_dien_thoai),sua_thong_tin_luc=clock_timestamp(),nguoi_sua_thong_tin_id=$4
        WHERE ma_id=$1 RETURNING ma_id,ten_khach,so_dien_thoai,sua_thong_tin_luc,nguoi_sua_thong_tin_id`,
    values,
  );
}

export function findDonGoiMonForNV18(connection: Connection, values: unknown[] = []) {
  return one<Order>(connection, 'SELECT * FROM buffet.don_goi_mon WHERE ma_id=$1', values);
}

export function listHieuChinhLuongGiaoForNV18(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT d.ma_id,d.chi_tiet_don_mon_id,d.giao_luc,d.so_luong,COALESCE((SELECT so_phan_sau FROM buffet.hieu_chinh_luong_giao c WHERE c.lan_giao_mon_id=d.ma_id ORDER BY lan_hieu_chinh DESC LIMIT 1),d.so_luong) AS effective_quantity FROM buffet.lan_giao_mon d JOIN buffet.chi_tiet_don_mon i ON i.ma_id=d.chi_tiet_don_mon_id WHERE i.don_goi_mon_id=$1 ORDER BY d.giao_luc',
    values,
  );
}

export function listPhanMonBiLoaiForNV18(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT e.* FROM buffet.phan_mon_bi_loai e JOIN buffet.chi_tiet_don_mon i ON i.ma_id=e.chi_tiet_don_mon_id WHERE i.don_goi_mon_id=$1',
    values,
  );
}

export function findDonGoiMonForUpdateForKH13(connection: Connection, values: unknown[] = []) {
  return one<Order>(
    connection,
    'SELECT * FROM buffet.don_goi_mon WHERE ma_id=$1 FOR UPDATE',
    values,
  );
}

export function findMonAnForKH13(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT d.* FROM buffet.mon_an d JOIN buffet.nhom_mon g ON g.ma_id=d.nhom_mon_id WHERE d.ma_id=$1 AND d.dang_hoat_dong AND g.dang_hoat_dong AND d.con_mon',
    values,
  );
}

export function updateChiTietDonMonForKH13(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.chi_tiet_don_mon SET so_phan_khach_dat=$2,ghi_chu=$3 WHERE ma_id=$1',
    values,
  );
}

export function deleteChiTietDonMonForKH13(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'DELETE FROM buffet.chi_tiet_don_mon WHERE don_goi_mon_id=$1 AND NOT(ma_id=ANY($2::uuid[]))',
    values,
  );
}

export function updateDonGoiMonForKH13(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'UPDATE buffet.don_goi_mon SET ghi_chu=$2 WHERE ma_id=$1 RETURNING *',
    values,
  );
}

export function insertHieuChinhDonChoForKH13(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'INSERT INTO buffet.hieu_chinh_don_cho(don_goi_mon_id,phien_thiet_bi_id,truoc_json,sau_json) VALUES($1,$2,$3,$4)',
    values,
  );
}

export function updateDonGoiMonForNV20(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "UPDATE buffet.don_goi_mon SET trang_thai='cancelled',huy_luc=clock_timestamp(),nhan_vien_huy_id=$2,ly_do_huy=$3 WHERE ma_id=$1 AND trang_thai='pending' RETURNING *",
    values,
  );
}

export function findYeuCauThanhToanForKH09(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT * FROM buffet.yeu_cau_thanh_toan WHERE luot_buffet_id=$1 ORDER BY yeu_cau_luc DESC LIMIT 1',
    values,
  );
}

export function insertYeuCauThanhToanForKH10(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'INSERT INTO buffet.yeu_cau_thanh_toan(luot_buffet_id,phien_thiet_bi_yeu_cau_id) VALUES($1,$2) RETURNING *',
    values,
  );
}

export function findYeuCauHoTroForKH11(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT * FROM buffet.yeu_cau_ho_tro WHERE luot_buffet_id=$1 AND trang_thai IN ('pending','accepted') ORDER BY tao_luc DESC LIMIT 1",
    values,
  );
}

export function findYeuCauHoTroForKH12(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT * FROM buffet.yeu_cau_ho_tro WHERE luot_buffet_id=$1 AND trang_thai IN ('pending','accepted') LIMIT 1",
    values,
  );
}

export function insertYeuCauHoTroForKH12(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'INSERT INTO buffet.yeu_cau_ho_tro(luot_buffet_id,phien_thiet_bi_id) VALUES($1,$2) RETURNING *',
    values,
  );
}

export function updateTicketTime(connection: Connection, values: unknown[], field: string) {
  const column = field === 'joined_at' ? 'tham_gia_luc' : 'roi_di_luc';
  return connection.query(`UPDATE buffet.ve_khach SET ${column}=$2 WHERE ma_id=$1`, values);
}

export function listOrdersWithGuest(
  connection: Connection,
  values: unknown[],
  options: { staff: boolean; ascending: boolean },
) {
  return connection.query(
    `SELECT m.*,d.ten_khach ${options.staff ? ', d.ma_id AS device_session_id,d.so_dien_thoai' : ''} FROM buffet.don_goi_mon m LEFT JOIN buffet.phien_thiet_bi d ON d.ma_id=m.phien_thiet_bi_tao_id WHERE ($1::uuid IS NULL OR m.luot_buffet_id=$1) AND ($2::text IS NULL OR m.trang_thai=$2) AND ($5::uuid IS NULL OR m.phien_thiet_bi_tao_id=$5) ORDER BY m.nhan_don_luc ${options.ascending ? 'ASC' : 'DESC'},m.ma_id LIMIT $3 OFFSET $4`,
    values,
  );
}

export function listVisitRequests(connection: Connection, values: unknown[], assistance: boolean) {
  const table = assistance ? 'yeu_cau_ho_tro' : 'yeu_cau_thanh_toan';
  const order = assistance ? 'tao_luc' : 'yeu_cau_luc';
  const deviceField = assistance ? 'phien_thiet_bi_id' : 'phien_thiet_bi_yeu_cau_id';
  return connection.query(
    `SELECT r.*,d.ma_id AS device_session_id,d.ten_khach,d.so_dien_thoai FROM buffet.${table} r LEFT JOIN buffet.phien_thiet_bi d ON d.ma_id=r.${deviceField} WHERE ($1::uuid IS NULL OR r.luot_buffet_id=$1) AND ($2::text IS NULL OR r.trang_thai=$2) ORDER BY r.${order},r.ma_id LIMIT $3 OFFSET $4`,
    values,
  );
}

export function findVisitRequest(connection: Connection, values: unknown[], payment: boolean) {
  const table = payment ? 'yeu_cau_thanh_toan' : 'yeu_cau_ho_tro';
  return one(connection, `SELECT * FROM buffet.${table} WHERE ma_id=$1`, values);
}

export function transitionVisitRequest(connection: Connection, values: unknown[], id: string) {
  const sql =
    id === 'NV30'
      ? "UPDATE buffet.yeu_cau_thanh_toan SET trang_thai='handled',xu_ly_luc=clock_timestamp(),nguoi_xu_ly_id=$2 WHERE ma_id=$1 AND trang_thai='open' RETURNING *"
      : id === 'NV27'
        ? "UPDATE buffet.yeu_cau_ho_tro SET trang_thai='accepted',tiep_nhan_luc=clock_timestamp(),nguoi_tiep_nhan_id=$2 WHERE ma_id=$1 AND trang_thai='pending' RETURNING *"
        : "UPDATE buffet.yeu_cau_ho_tro SET trang_thai='completed',hoan_tat_luc=clock_timestamp(),nguoi_hoan_tat_id=$2,ghi_chu=$3 WHERE ma_id=$1 AND trang_thai='accepted' RETURNING *";
  return one(connection, sql, values);
}
