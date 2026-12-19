/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/operations.repository.ts
 * Vai trò: Các câu SQL phục vụ bàn, lượt, vé, đơn, giao món và lịch sử điều chỉnh.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: findVeKhachForAddTickets, insertVeKhachForAddTickets, listHieuChinhLuongGiaoForItemProgress, updateDonGoiMonForFinishOrder, findDonGoiMonForUnsettled (và các hàm bên dưới).
 */
import type { Connection } from '../models/database.js';
import type { Order } from '../models/order.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function findVeKhachForAddTickets(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT COALESCE(max(so_ve),0) AS n FROM buffet.ve_khach WHERE luot_buffet_id=$1',
    values,
  );
}

export function insertVeKhachForAddTickets(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    `INSERT INTO buffet.ve_khach(luot_buffet_id,so_ve,nhom_tuoi,goi_ban_dau_phut,tien_ve_ban_dau_vnd,tham_gia_luc,nguoi_ghi_nhan_id) VALUES($1,$2,$3,$4,$5,COALESCE($7::timestamptz,clock_timestamp()),$6) RETURNING *`,
    values,
  );
}

export function listHieuChinhLuongGiaoForItemProgress(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    `SELECT i.*,
 COALESCE((SELECT sum(COALESCE((SELECT sc.so_phan_sau FROM buffet.hieu_chinh_luong_giao sc WHERE sc.lan_giao_mon_id=d.ma_id ORDER BY lan_hieu_chinh DESC LIMIT 1),d.so_luong)) FROM buffet.lan_giao_mon d WHERE d.chi_tiet_don_mon_id=i.ma_id),0)::int AS served,
 COALESCE((SELECT sum(e.so_luong) FROM buffet.phan_mon_bi_loai e WHERE e.chi_tiet_don_mon_id=i.ma_id AND e.giai_doan_duyet='after_approval'),0)::int AS excluded_after
 FROM buffet.chi_tiet_don_mon i WHERE don_goi_mon_id=$1 ORDER BY so_dong`,
    values,
  );
}

export function updateDonGoiMonForFinishOrder(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "UPDATE buffet.don_goi_mon SET trang_thai='completed',hoan_tat_luc=clock_timestamp() WHERE ma_id=$1 AND trang_thai='approved'",
    values,
  );
}

export function findDonGoiMonForUnsettled(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT count(*)::int AS n FROM buffet.don_goi_mon WHERE luot_buffet_id=$1 AND trang_thai IN ('pending','approved')",
    values,
  );
}

export function listBanAnForTables(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `SELECT t.*,v.ma_id AS luot_buffet_id,v.han_goi_mon FROM buffet.ban_an t LEFT JOIN buffet.luot_buffet v ON v.ban_an_id=t.ma_id AND v.trang_thai='open' ORDER BY t.ma LIMIT $1 OFFSET $2`,
    values,
  );
}

export function listLuotBuffetForVisits(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.luot_buffet ORDER BY mo_luc DESC LIMIT $1 OFFSET $2',
    values,
  );
}

export function findLuotBuffetForVisit(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id,ban_an_id,trang_thai,so_phut_goi_hien_tai,mo_luc,han_goi_mon,dong_luc FROM buffet.luot_buffet WHERE ma_id=$1',
    values,
  );
}

export function listVeKhachForTickets(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1 ORDER BY so_ve LIMIT $2 OFFSET $3',
    values,
  );
}

export function listPhienThietBiForDevices(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT ma_id,luot_buffet_id,tham_gia_luc,truy_cap_gan_nhat_luc,thu_hoi_luc,ly_do_thu_hoi FROM buffet.phien_thiet_bi WHERE luot_buffet_id=$1 ORDER BY tham_gia_luc DESC LIMIT $2 OFFSET $3',
    values,
  );
}

export function listYeuCauThanhToanForPaymentRequests(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    'SELECT * FROM buffet.yeu_cau_thanh_toan WHERE luot_buffet_id=$1 ORDER BY yeu_cau_luc DESC LIMIT $2 OFFSET $3',
    values,
  );
}

export function listHieuChinhSoKhachForHistory(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.hieu_chinh_so_khach WHERE luot_buffet_id=$1 ORDER BY ghi_nhan_luc DESC LIMIT $2 OFFSET $3',
    values,
  );
}

export function listThayDoiThoiGianForHistory(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.thay_doi_thoi_gian WHERE luot_buffet_id=$1 ORDER BY xac_nhan_luc DESC LIMIT $2 OFFSET $3',
    values,
  );
}

export function listDonGoiMonForOperations(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.don_goi_mon WHERE luot_buffet_id=$1 ORDER BY nhan_don_luc DESC LIMIT $2 OFFSET $3',
    values,
  );
}

export function findDonGoiMonForOperations(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT luot_buffet_id FROM buffet.don_goi_mon WHERE ma_id=$1', values);
}

export function findChiTietDonMonForOperations(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT luot_buffet_id FROM buffet.chi_tiet_don_mon WHERE ma_id=$1',
    values,
  );
}

export function findLanGiaoMonForOperations(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT i.luot_buffet_id FROM buffet.lan_giao_mon d JOIN buffet.chi_tiet_don_mon i ON i.ma_id=d.chi_tiet_don_mon_id WHERE d.ma_id=$1',
    values,
  );
}

export function findPhienThietBiForOperations(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT luot_buffet_id FROM buffet.phien_thiet_bi WHERE ma_id=$1', values);
}

export function insertBanAnForCreateTable(connection: Connection, values: unknown[] = []) {
  return one(connection, 'INSERT INTO buffet.ban_an(ma,ten_ban) VALUES($1,$2) RETURNING *', values);
}

export function listBanAnForUpdateForTableStatus(connection: Connection, values: unknown[] = []) {
  return connection.query('SELECT ma_id FROM buffet.ban_an WHERE ma_id=$1 FOR UPDATE', values);
}

export function findLuotBuffetForTableStatus(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT ma_id FROM buffet.luot_buffet WHERE ban_an_id=$1 AND trang_thai='open'",
    values,
  );
}

export function updateBanAnForTableStatus(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'UPDATE buffet.ban_an SET dang_hoat_dong=$2 WHERE ma_id=$1 RETURNING *',
    values,
  );
}

export function findBanAnForUpdateForOpenVisit(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT * FROM buffet.ban_an WHERE ma_id=$1 AND dang_hoat_dong FOR UPDATE',
    values,
  );
}

export function listDatabaseForOpenVisit(connection: Connection, values: unknown[] = []) {
  return connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ', values);
}

export function findPhienBanChinhSachForOpenVisit(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT * FROM buffet.phien_ban_chinh_sach WHERE trang_thai IN ('published','retired') AND hieu_luc_tu_luc<=COALESCE($1::timestamptz,now()) AND ($1::timestamptz IS NULL OR cong_bo_luc<=$1) ORDER BY hieu_luc_tu_luc DESC,ma_id LIMIT 1",
    values,
  );
}

export function listMucGiaChinhSachForOpenVisit(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.muc_gia_chinh_sach WHERE phien_ban_chinh_sach_id=$1',
    values,
  );
}

export function listKhuyenMaiChinhSachForOpenVisit(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.khuyen_mai_chinh_sach WHERE phien_ban_chinh_sach_id=$1',
    values,
  );
}

export function insertLuotBuffetForOpenVisit(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    `INSERT INTO buffet.luot_buffet(ban_an_id,phien_ban_chinh_sach_id,anh_chup_chinh_sach,du_dieu_kien_le_khi_mo,so_phut_goi_hien_tai,mo_luc,han_goi_mon,nguoi_mo_id,nguon_ghi_nhan,ma_doi_chieu_giay) VALUES($1,$2,$3,$4,$5,$6,$7,$8,CASE WHEN $9::text IS NULL THEN 'live' ELSE 'paper' END,$9) RETURNING *`,
    values,
  );
}

export function findPhienThietBiForOperations2(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id FROM buffet.phien_thiet_bi WHERE ma_id=$1 AND luot_buffet_id=$2 AND thu_hoi_luc IS NULL',
    values,
  );
}

export function listVeKhachForUpdateForDepart(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1 AND ma_id=ANY($2::uuid[]) AND huy_hieu_luc IS NULL AND roi_di_luc IS NULL FOR UPDATE',
    values,
  );
}

export function updateVeKhachForDepart(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.ve_khach SET roi_di_luc=COALESCE($2::timestamptz,clock_timestamp()) WHERE ma_id=ANY($1::uuid[])',
    values,
  );
}

export function findVeKhachForUpdateForCorrectTicket(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    'SELECT * FROM buffet.ve_khach WHERE ma_id=$1 AND luot_buffet_id=$2 AND huy_hieu_luc IS NULL FOR UPDATE',
    values,
  );
}

export function insertHieuChinhSoKhachForCorrectTicket(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    `INSERT INTO buffet.hieu_chinh_so_khach(luot_buffet_id,ve_khach_id,ten_truong_du_lieu,gia_tri_truoc_json,gia_tri_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,'age_category',$3,$4,$5,$6)`,
    values,
  );
}

export function updateVeKhachForCorrectTicket(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.ve_khach SET nhom_tuoi=$2,tien_ve_ban_dau_vnd=$3 WHERE ma_id=$1',
    values,
  );
}

export function listPhiThoiGianVeForUpdateForCorrectTicket(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    `SELECT tc.*,ch.so_phut_them FROM buffet.phi_thoi_gian_ve tc JOIN buffet.thay_doi_thoi_gian ch ON ch.ma_id=tc.thay_doi_thoi_gian_id WHERE tc.ve_khach_id=$1 FOR UPDATE OF tc`,
    values,
  );
}

export function findHieuChinhPhiVeForCorrectTicket(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT * FROM buffet.hieu_chinh_phi_ve WHERE phi_thoi_gian_ve_id=$1 ORDER BY lan_hieu_chinh DESC LIMIT 1',
    values,
  );
}

export function insertHieuChinhPhiVeForCorrectTicket(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    `INSERT INTO buffet.hieu_chinh_phi_ve(phi_thoi_gian_ve_id,lan_hieu_chinh,so_tien_truoc_vnd,so_tien_sau_vnd,ly_do,chi_tiet_truoc_json,chi_tiet_sau_json,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
    values,
  );
}

export function findVeKhachForInvalidateTicket(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT count(*)::int AS n FROM buffet.ve_khach WHERE luot_buffet_id=$1 AND huy_hieu_luc IS NULL',
    values,
  );
}

export function updateVeKhachForInvalidateTicket(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.ve_khach SET huy_hieu_luc=clock_timestamp(),nguoi_huy_hieu_id=$2,ly_do_huy_hieu=$3 WHERE ma_id=$1',
    values,
  );
}

export function insertHieuChinhSoKhachForInvalidateTicket(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    "INSERT INTO buffet.hieu_chinh_so_khach(luot_buffet_id,ve_khach_id,ten_truong_du_lieu,gia_tri_truoc_json,gia_tri_sau_json,ly_do,nhan_vien_id) VALUES($1,$2,'ticket_count','1','0',$3,$4)",
    values,
  );
}

export function updateYeuCauThanhToanForHandlePaymentRequest(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    "UPDATE buffet.yeu_cau_thanh_toan SET trang_thai='handled',xu_ly_luc=clock_timestamp(),nguoi_xu_ly_id=$3 WHERE ma_id=$1 AND luot_buffet_id=$2 AND trang_thai='open' RETURNING *",
    values,
  );
}

export function findThayDoiThoiGianForUpgrade(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id FROM buffet.thay_doi_thoi_gian WHERE luot_buffet_id=$1 LIMIT 1',
    values,
  );
}

export function listVeKhachForUpdateForExtend(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1 AND roi_di_luc IS NULL AND huy_hieu_luc IS NULL FOR UPDATE',
    values,
  );
}

export function insertThayDoiThoiGianForExtend(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    `INSERT INTO buffet.thay_doi_thoi_gian(luot_buffet_id,loai_thay_doi,so_phut_them,goi_truoc,goi_sau,han_truoc,han_sau,xac_nhan_luc,nhan_vien_id,ly_do) VALUES($1,$2,$3,$4,$5,$6,$7,COALESCE($10::timestamptz,clock_timestamp()),$8,$9) RETURNING *`,
    values,
  );
}

export function insertPhiThoiGianVeForExtend(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'INSERT INTO buffet.phi_thoi_gian_ve(luot_buffet_id,thay_doi_thoi_gian_id,ve_khach_id,loai_phi,so_tien_vnd) VALUES($1,$2,$3,$4,$5)',
    values,
  );
}

export function updateLuotBuffetForExtend(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.luot_buffet SET so_phut_goi_hien_tai=$2,han_goi_mon=$3 WHERE ma_id=$1',
    values,
  );
}

export function updatePhienThietBiForRevokeDevice(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.phien_thiet_bi SET thu_hoi_luc=clock_timestamp(),nguoi_thu_hoi_id=$2,ly_do_thu_hoi=$3 WHERE ma_id=$1 AND thu_hoi_luc IS NULL',
    values,
  );
}

export function listMonAnForCreateOrder(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `SELECT d.* FROM buffet.mon_an d JOIN buffet.nhom_mon g ON g.ma_id=d.nhom_mon_id WHERE d.ma_id=ANY($1::uuid[]) AND d.dang_hoat_dong AND d.con_mon AND g.dang_hoat_dong`,
    values,
  );
}

export function insertDonGoiMonForCreateOrder(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'INSERT INTO buffet.don_goi_mon(luot_buffet_id,phien_thiet_bi_tao_id,ghi_chu,nhan_don_luc) VALUES($1,$2,$3,clock_timestamp()) RETURNING *',
    values,
  );
}

export function insertChiTietDonMonForCreateOrder(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `INSERT INTO buffet.chi_tiet_don_mon(don_goi_mon_id,luot_buffet_id,mon_an_id,so_dong,ten_mon_chup_luc_dat,quy_cach_phan_chup_luc_dat,phien_ban_noi_dung_chup_luc_dat,so_phan_khach_dat,ghi_chu) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    values,
  );
}

export function findDonGoiMonForUpdateForCancelOrder(
  connection: Connection,
  values: unknown[] = [],
) {
  return one<Order>(
    connection,
    'SELECT * FROM buffet.don_goi_mon WHERE ma_id=$1 FOR UPDATE',
    values,
  );
}

export function updateDonGoiMonForCancelOrder(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "UPDATE buffet.don_goi_mon SET trang_thai='cancelled',huy_luc=clock_timestamp(),phien_thiet_bi_huy_id=$2,ly_do_huy=$3 WHERE ma_id=$1 RETURNING *",
    values,
  );
}

export function listChiTietDonMonForUpdateForApprove(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    'SELECT * FROM buffet.chi_tiet_don_mon WHERE don_goi_mon_id=$1 FOR UPDATE',
    values,
  );
}

export function updateChiTietDonMonForApprove(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.chi_tiet_don_mon SET so_phan_duyet=$2 WHERE ma_id=$1',
    values,
  );
}

export function insertPhanMonBiLoaiForApprove(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "INSERT INTO buffet.phan_mon_bi_loai(chi_tiet_don_mon_id,giai_doan_duyet,so_luong,ly_do,nguoi_ghi_nhan_id) VALUES($1,'before_approval',$2,$3,$4)",
    values,
  );
}

export function insertHangDoiCapNhatMonForApprove(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'INSERT INTO buffet.hang_doi_cap_nhat_mon(mon_an_id,con_mon,nhan_vien_id) VALUES($1,false,$2)',
    values,
  );
}

export function updateDonGoiMonForApprove(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.don_goi_mon SET trang_thai=$2,quyet_dinh_luc=clock_timestamp(),nguoi_quyet_dinh_id=$3 WHERE ma_id=$1',
    values,
  );
}

export function findMayInForApprove(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id FROM buffet.may_in WHERE dang_hoat_dong ORDER BY tao_luc LIMIT 1',
    values,
  );
}

export function insertCongViecInForApprove(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "INSERT INTO buffet.cong_viec_in(don_goi_mon_id,may_in_id,loai_tai_lieu,noi_dung_in_chup_luc_tao_json,nguoi_yeu_cau_id) VALUES($1,$2,'kitchen_ticket',$3,$4)",
    values,
  );
}

export function findLanGiaoMonForUpdateForCorrectServing(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(connection, 'SELECT * FROM buffet.lan_giao_mon WHERE ma_id=$1 FOR UPDATE', values);
}

export function findChiTietDonMonForUpdateForServe(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.chi_tiet_don_mon WHERE ma_id=$1 FOR UPDATE', values);
}

export function findHieuChinhLuongGiaoForCorrectServing(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    'SELECT * FROM buffet.hieu_chinh_luong_giao WHERE lan_giao_mon_id=$1 ORDER BY lan_hieu_chinh DESC LIMIT 1',
    values,
  );
}

export function insertHieuChinhLuongGiaoForCorrectServing(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    `INSERT INTO buffet.hieu_chinh_luong_giao(lan_giao_mon_id,lan_hieu_chinh,so_phan_truoc,so_phan_sau,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6)`,
    values,
  );
}

export function updateDonGoiMonForCorrectServing(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "UPDATE buffet.don_goi_mon SET trang_thai='approved',hoan_tat_luc=NULL WHERE ma_id=$1",
    values,
  );
}

export function insertLanGiaoMonForServe(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'INSERT INTO buffet.lan_giao_mon(chi_tiet_don_mon_id,so_luong,giao_luc,nhan_vien_id) VALUES($1,$2,COALESCE($4::timestamptz,clock_timestamp()),$3)',
    values,
  );
}

export function insertPhanMonBiLoaiForServe(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "INSERT INTO buffet.phan_mon_bi_loai(chi_tiet_don_mon_id,giai_doan_duyet,so_luong,ly_do,nguoi_ghi_nhan_id) VALUES($1,'after_approval',$2,$3,$4)",
    values,
  );
}

export function insertYeuCauThanhToanForRequestPayment(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    'INSERT INTO buffet.yeu_cau_thanh_toan(luot_buffet_id,phien_thiet_bi_yeu_cau_id) VALUES($1,$2) RETURNING *',
    values,
  );
}

export function findHoaDonForCloseVisit(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT ma_id FROM buffet.hoa_don WHERE luot_buffet_id=$1 AND trang_thai='paid'",
    values,
  );
}

export function updateVeKhachForCloseVisit(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.ve_khach SET roi_di_luc=COALESCE(roi_di_luc,clock_timestamp()) WHERE luot_buffet_id=$1 AND huy_hieu_luc IS NULL',
    values,
  );
}

export function updatePhienThietBiForCloseVisit(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.phien_thiet_bi SET thu_hoi_luc=clock_timestamp(),nguoi_thu_hoi_id=$2,ly_do_thu_hoi=$3 WHERE luot_buffet_id=$1 AND thu_hoi_luc IS NULL',
    values,
  );
}

export function updateLuotBuffetForCloseVisit(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "UPDATE buffet.luot_buffet SET trang_thai='closed',dong_luc=COALESCE($3::timestamptz,clock_timestamp()),nguoi_dong_id=$2 WHERE ma_id=$1 RETURNING *",
    values,
  );
}
