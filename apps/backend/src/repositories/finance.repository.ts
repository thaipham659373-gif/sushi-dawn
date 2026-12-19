/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/finance.repository.ts
 * Vai trò: Các câu SQL phục vụ hóa đơn, khoản thu/hoàn, chứng từ và print outbox.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: listEffectivePaymentsForReceipt, listPhienThietBiForGuestInfo, findHangDoiChuyenInForPrintedGuestInfo, findHoaDonForBillView, findLuotBuffetForBillView (và các hàm bên dưới).
 */
import type { Connection } from '../models/database.js';
import type { Invoice } from '../models/invoice.js';
import type { Visit } from '../models/visit.js';
import { one } from './database.js';

export function listEffectivePaymentsForReceipt(connection: Connection, values: unknown[]) {
  return connection.query(
    'SELECT phuong_thuc,so_tien_thuc_nhan_vnd,tien_thua_vnd,so_tien_ap_dung_vnd FROM buffet.khoan_thanh_toan_hieu_luc WHERE hoa_don_id=$1',
    values,
  );
}

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function listPhienThietBiForGuestInfo(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `SELECT DISTINCT ON (so_dien_thoai) ten_khach,so_dien_thoai,ma_id
    FROM buffet.phien_thiet_bi WHERE luot_buffet_id=$1 AND thu_hoi_luc IS NULL
      AND ten_khach IS NOT NULL AND so_dien_thoai IS NOT NULL
    ORDER BY so_dien_thoai, (ma_id=$2::uuid) DESC NULLS LAST, tham_gia_luc DESC, ma_id`,
    values,
  );
}

export function findHangDoiChuyenInForPrintedGuestInfo(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    "SELECT noi_dung_in_chup_luc_tao_json AS guest_print_payload FROM buffet.hang_doi_chuyen_in WHERE hoa_don_id=$1 AND phien_ban_hoa_don=$2 AND loai_tai_lieu='payment_bill' ORDER BY tao_luc LIMIT 1",
    values,
  );
}

export function findHoaDonForBillView(connection: Connection, values: unknown[] = []) {
  return one<Invoice>(connection, 'SELECT * FROM buffet.hoa_don WHERE luot_buffet_id=$1', values);
}

export function findLuotBuffetForBillView(connection: Connection, values: unknown[] = []) {
  return one<Visit>(connection, 'SELECT * FROM buffet.luot_buffet WHERE ma_id=$1', values);
}

export function listVeKhachForBillView(connection: Connection, values: unknown[] = []) {
  return connection.query('SELECT * FROM buffet.ve_khach WHERE luot_buffet_id=$1', values);
}

export function listHieuChinhPhiVeForBillView(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `SELECT ch.*,COALESCE((SELECT so_tien_sau_vnd FROM buffet.hieu_chinh_phi_ve cc WHERE cc.phi_thoi_gian_ve_id=ch.ma_id ORDER BY lan_hieu_chinh DESC LIMIT 1),ch.so_tien_vnd) AS effective_amount_vnd FROM buffet.phi_thoi_gian_ve ch WHERE luot_buffet_id=$1`,
    values,
  );
}

export function listChiTietHoaDonForBillView(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT loai_khoan_tinh,mo_ta,so_luong,so_tien_vnd FROM buffet.chi_tiet_hoa_don WHERE hoa_don_id=$1 AND phien_ban_chot_bill=$2 ORDER BY tao_luc,ma_id',
    values,
  );
}

export function listKhoanThanhToanHieuLucForBillView(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    'SELECT ma_id,phuong_thuc,so_tien_thuc_nhan_vnd,tien_thua_vnd,so_tien_ap_dung_vnd,thuc_nhan_luc FROM buffet.khoan_thanh_toan_hieu_luc WHERE hoa_don_id=$1 ORDER BY thuc_nhan_luc',
    values,
  );
}

export function listTaiKhoanNhanTienForBanks(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.tai_khoan_nhan_tien WHERE dang_hoat_dong ORDER BY tao_luc LIMIT $1 OFFSET $2',
    values,
  );
}

export function listHoaDonForInvoices(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT ma_id,luot_buffet_id,ma_hoa_don,trang_thai,tong_tien_phai_thu_vnd,thu_du_luc FROM buffet.hoa_don ORDER BY tao_luc DESC LIMIT $1 OFFSET $2',
    values,
  );
}

export function listTepChungTuForAttachments(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `SELECT a.ma_id,a.khoan_thanh_toan_id,a.khoan_hoan_tien_id,a.loai_tap_tin,a.kich_thuoc_byte,a.tai_len_luc FROM buffet.tep_chung_tu a LEFT JOIN buffet.khoan_thanh_toan p ON p.ma_id=a.khoan_thanh_toan_id LEFT JOIN buffet.khoan_hoan_tien r ON r.ma_id=a.khoan_hoan_tien_id WHERE COALESCE(p.hoa_don_id,r.hoa_don_id)=$1 ORDER BY a.tai_len_luc LIMIT $2 OFFSET $3`,
    values,
  );
}

export function insertTaiKhoanNhanTienForCreateBank(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    'INSERT INTO buffet.tai_khoan_nhan_tien(ten_ngan_hang,so_tai_khoan,chu_tai_khoan) VALUES($1,$2,$3) RETURNING *',
    values,
  );
}

export function findHoaDonForFinance(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT luot_buffet_id FROM buffet.hoa_don WHERE ma_id=$1', values);
}

export function findKhoanThanhToanForFinance(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT i.luot_buffet_id FROM buffet.khoan_thanh_toan p JOIN buffet.hoa_don i ON i.ma_id=p.hoa_don_id WHERE p.ma_id=$1',
    values,
  );
}

export function findHoaDonForUpdateForFinance(connection: Connection, values: unknown[] = []) {
  return one<Invoice>(connection, 'SELECT * FROM buffet.hoa_don WHERE ma_id=$1 FOR UPDATE', values);
}

export function findKhoanThanhToanHieuLucForFinance(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    'SELECT COALESCE(sum(so_tien_ap_dung_vnd),0) AS n FROM buffet.khoan_thanh_toan_hieu_luc WHERE hoa_don_id=$1',
    values,
  );
}

export function findMayInForFinance(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id FROM buffet.may_in WHERE dang_hoat_dong ORDER BY tao_luc LIMIT 1',
    values,
  );
}

export function updateHoaDonForFinance(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "UPDATE buffet.hoa_don SET trang_thai='paid',thu_du_luc=clock_timestamp(),nguoi_xac_nhan_thu_du_id=$2 WHERE ma_id=$1",
    values,
  );
}

export function insertSuKienHoaDonForFinance(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "INSERT INTO buffet.su_kien_hoa_don(hoa_don_id,phien_ban_chot_bill,loai_su_kien,chi_tiet_json,nhan_vien_id) VALUES($1,$2,'paid_in_full','{}',$3)",
    values,
  );
}

export function findHangDoiChuyenInForFinance(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT ma_id,trang_thai FROM buffet.hang_doi_chuyen_in WHERE hoa_don_id=$1 AND phien_ban_hoa_don=$2 AND loai_tai_lieu='payment_bill'",
    values,
  );
}

export function listChiTietHoaDonForFinance(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT mo_ta,so_tien_vnd FROM buffet.chi_tiet_hoa_don WHERE hoa_don_id=$1 AND phien_ban_chot_bill=$2',
    values,
  );
}

export function insertHangDoiChuyenInForFinance(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "INSERT INTO buffet.hang_doi_chuyen_in(hoa_don_id,phien_ban_hoa_don,may_in_id,loai_tai_lieu,noi_dung_in_chup_luc_tao_json,nguoi_yeu_cau_id) VALUES($1,$2,$3,'payment_bill',$4,$5) RETURNING ma_id,trang_thai",
    values,
  );
}

export function findHoaDonForUpdateForCheckout(connection: Connection, values: unknown[] = []) {
  return one<Invoice>(
    connection,
    'SELECT * FROM buffet.hoa_don WHERE luot_buffet_id=$1 FOR UPDATE',
    values,
  );
}

export function findTaiKhoanNhanTienForCheckout(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT * FROM buffet.tai_khoan_nhan_tien WHERE ma_id=$1 AND dang_hoat_dong FOR SHARE',
    values,
  );
}

export function findTaiKhoanNhanTienForCheckout2(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT * FROM buffet.tai_khoan_nhan_tien WHERE dang_hoat_dong ORDER BY tao_luc DESC,ma_id LIMIT 1 FOR SHARE',
    values,
  );
}

export function insertHoaDonForCheckout(connection: Connection, values: unknown[] = []) {
  return one<Invoice>(
    connection,
    'INSERT INTO buffet.hoa_don(luot_buffet_id,ma_hoa_don) VALUES($1,$2) RETURNING *',
    values,
  );
}

export function updateHoaDonForCheckout(connection: Connection, values: unknown[] = []) {
  return one<Invoice>(
    connection,
    `UPDATE buffet.hoa_don SET trang_thai=$2,phien_ban_chot_bill=$3,tong_tien_phai_thu_vnd=$4,anh_chup_cach_tinh_gia_json=$5,phuong_thuc_thanh_toan=$6,chot_bill_luc=clock_timestamp(),nguoi_chot_bill_id=$7,tai_khoan_nhan_tien_id=$8,anh_chup_tai_khoan_nhan_json=$9,thu_du_luc=CASE WHEN $10 THEN clock_timestamp() END,nguoi_xac_nhan_thu_du_id=CASE WHEN $10 THEN $7::uuid END WHERE ma_id=$1 RETURNING *`,
    values,
  );
}

export function insertChiTietHoaDonForCheckout(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'INSERT INTO buffet.chi_tiet_hoa_don(hoa_don_id,luot_buffet_id,phien_ban_chot_bill,ve_khach_id,loai_khoan_tinh,mo_ta,so_tien_vnd,doi_tuong_nguon_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
    values,
  );
}

export function insertSuKienHoaDonForCheckout(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "INSERT INTO buffet.su_kien_hoa_don(hoa_don_id,phien_ban_chot_bill,loai_su_kien,chi_tiet_json,nhan_vien_id) VALUES($1,$2,'checkout',$3,$4)",
    values,
  );
}

export function findKhoanThanhToanForCancelCheckout(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    'SELECT ma_id FROM buffet.khoan_thanh_toan WHERE hoa_don_id=$1 LIMIT 1',
    values,
  );
}

export function updateHoaDonForCancelCheckout(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "UPDATE buffet.hoa_don SET trang_thai='draft',chot_bill_luc=NULL,nguoi_chot_bill_id=NULL,phuong_thuc_thanh_toan=NULL,tai_khoan_nhan_tien_id=NULL,anh_chup_tai_khoan_nhan_json=NULL WHERE ma_id=$1",
    values,
  );
}

export function insertSuKienHoaDonForCancelCheckout(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    "INSERT INTO buffet.su_kien_hoa_don(hoa_don_id,phien_ban_chot_bill,loai_su_kien,chi_tiet_json,nhan_vien_id) VALUES($1,$2,'checkout_cancelled',$3,$4)",
    values,
  );
}

export function insertKhoanThanhToanForRecordPayment(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    `INSERT INTO buffet.khoan_thanh_toan(hoa_don_id,phien_ban_chot_bill,phuong_thuc,so_tien_thuc_nhan_vnd,tien_thua_vnd,so_tien_ap_dung_vnd,tai_khoan_nhan_tien_id,ma_giao_dich_ngan_hang,thuc_nhan_luc,nguoi_xac_nhan_id,nguon_ghi_nhan,ma_doi_chieu_giay) VALUES($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($10::timestamptz,clock_timestamp()),$9,CASE WHEN $11::text IS NULL THEN 'live' ELSE 'paper' END,$11) RETURNING *`,
    values,
  );
}

export function insertSuKienHoaDonForRecordPayment(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "INSERT INTO buffet.su_kien_hoa_don(hoa_don_id,phien_ban_chot_bill,loai_su_kien,chi_tiet_json,nhan_vien_id) VALUES($1,$2,'payment_recorded',$3,$4)",
    values,
  );
}

export function findKhoanThanhToanForUpdateForCorrectPayment(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(connection, 'SELECT * FROM buffet.khoan_thanh_toan WHERE ma_id=$1 FOR UPDATE', values);
}

export function findKhoanThanhToanHieuLucForCorrectPayment(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(connection, 'SELECT * FROM buffet.khoan_thanh_toan_hieu_luc WHERE ma_id=$1', values);
}

export function findHieuChinhKhoanThanhToanForCorrectPayment(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    'SELECT lan_hieu_chinh FROM buffet.hieu_chinh_khoan_thanh_toan WHERE khoan_thanh_toan_id=$1 ORDER BY lan_hieu_chinh DESC LIMIT 1',
    values,
  );
}

export function findKhoanHoanTienForCorrectPayment(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT COALESCE(sum(so_tien_vnd),0) AS n FROM buffet.khoan_hoan_tien WHERE khoan_thanh_toan_id=$1 AND loai_hoan_tien='excess_change'",
    values,
  );
}

export function insertHieuChinhKhoanThanhToanForCorrectPayment(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    `INSERT INTO buffet.hieu_chinh_khoan_thanh_toan(khoan_thanh_toan_id,hoa_don_id,phuong_thuc,lan_hieu_chinh,tien_nhan_truoc_vnd,tien_nhan_sau_vnd,tien_thua_truoc_vnd,tien_thua_sau_vnd,tien_ap_dung_truoc_vnd,tien_ap_dung_sau_vnd,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10,$11) RETURNING *`,
    values,
  );
}

export function listKhoanThanhToanForUpdateForRefund(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    'SELECT ma_id FROM buffet.khoan_thanh_toan WHERE ma_id=$1 FOR UPDATE',
    values,
  );
}

export function listKhoanHoanTienForRefund(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT loai_hoan_tien,sum(so_tien_vnd) AS n FROM buffet.khoan_hoan_tien WHERE khoan_thanh_toan_id=$1 GROUP BY loai_hoan_tien',
    values,
  );
}

export function insertKhoanHoanTienForRefund(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    `INSERT INTO buffet.khoan_hoan_tien(khoan_thanh_toan_id,hoa_don_id,phuong_thuc,loai_hoan_tien,so_tien_vnd,ly_do,tai_khoan_nhan_tien_id,ma_giao_dich_ngan_hang,thuc_hoan_luc,nguoi_hoan_id,nguon_ghi_nhan,ma_doi_chieu_giay) VALUES($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($10::timestamptz,clock_timestamp()),$9,CASE WHEN $11::text IS NULL THEN 'live' ELSE 'paper' END,$11) RETURNING *`,
    values,
  );
}

export function findMayInForProvisional(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id FROM buffet.may_in WHERE ma_id=$1 AND dang_hoat_dong',
    values,
  );
}

export function findKhoanThanhToanForProvisional(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT COALESCE(sum(so_tien_ap_dung_vnd),0) AS n FROM buffet.khoan_thanh_toan WHERE hoa_don_id=$1',
    values,
  );
}

export function listKhoanThanhToanForProvisional(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT phuong_thuc,so_tien_thuc_nhan_vnd,tien_thua_vnd,so_tien_ap_dung_vnd FROM buffet.khoan_thanh_toan WHERE hoa_don_id=$1',
    values,
  );
}

export function findHangDoiChuyenInForProvisional(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT ma_id FROM buffet.hang_doi_chuyen_in WHERE hoa_don_id=$1 AND phien_ban_hoa_don=$2 AND loai_tai_lieu=$3 AND noi_dung_in_chup_luc_tao_json->>'remainingVnd'=$4",
    values,
  );
}

export function insertHangDoiChuyenInForProvisional(
  connection: Connection,
  values: unknown[] = [],
) {
  return one(
    connection,
    'INSERT INTO buffet.hang_doi_chuyen_in(hoa_don_id,phien_ban_hoa_don,may_in_id,loai_tai_lieu,noi_dung_in_chup_luc_tao_json,nguoi_yeu_cau_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING ma_id,trang_thai',
    values,
  );
}
