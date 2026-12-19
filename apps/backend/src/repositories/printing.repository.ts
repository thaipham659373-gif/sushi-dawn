/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/printing.repository.ts
 * Vai trò: Các câu SQL phục vụ máy in, agent, lease, lần in và outbox.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: listHangDoiChuyenInForUpdateForDispatchOutbox, insertCongViecInForDispatchOutbox, updateHangDoiChuyenInForDispatchOutbox, listMayInForPrinters, listCongViecInForJobs (và các hàm bên dưới).
 */
import type { Connection } from '../models/database.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function listHangDoiChuyenInForUpdateForDispatchOutbox(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    "SELECT * FROM buffet.hang_doi_chuyen_in WHERE trang_thai='pending' ORDER BY tao_luc FOR UPDATE SKIP LOCKED LIMIT 20",
    values,
  );
}

export function insertCongViecInForDispatchOutbox(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `INSERT INTO buffet.cong_viec_in(ma_id,hoa_don_id,phien_ban_hoa_don,may_in_id,loai_tai_lieu,noi_dung_in_chup_luc_tao_json,nguoi_yeu_cau_id) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(ma_id) DO NOTHING`,
    values,
  );
}

export function updateHangDoiChuyenInForDispatchOutbox(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    "UPDATE buffet.hang_doi_chuyen_in SET trang_thai='delivered',chuyen_luc=clock_timestamp() WHERE ma_id=$1",
    values,
  );
}

export function listMayInForPrinters(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.may_in ORDER BY tao_luc LIMIT $1 OFFSET $2',
    values,
  );
}

export function listCongViecInForJobs(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT ma_id,don_goi_mon_id,hoa_don_id,loai_tai_lieu,trang_thai,du_dieu_kien_thu_lai,tao_luc,ket_thuc_luc FROM buffet.cong_viec_in ORDER BY tao_luc DESC LIMIT $1 OFFSET $2',
    values,
  );
}

export function insertMayInForCreatePrinter(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "INSERT INTO buffet.may_in(ma,ten,che_do_ket_noi) VALUES($1,$2,'simulation') RETURNING *",
    values,
  );
}

export function insertTacNhanInForCreateAgent(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'INSERT INTO buffet.tac_nhan_in(ten,ma_bam_token) VALUES($1,$2) RETURNING ma_id,ten',
    values,
  );
}

export function updateTacNhanInForRevokeAgent(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'UPDATE buffet.tac_nhan_in SET dang_hoat_dong=false,thu_hoi_luc=clock_timestamp() WHERE ma_id=$1 RETURNING ma_id',
    values,
  );
}

export function updateCongViecInForClaim(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "UPDATE buffet.cong_viec_in SET trang_thai='unknown',ket_thuc_luc=clock_timestamp(),du_dieu_kien_thu_lai=false WHERE trang_thai IN ('claimed','sending') AND het_han_nhan_viec_luc<clock_timestamp() RETURNING ma_id",
    values,
  );
}

export function updateLanThuInForClaim(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "UPDATE buffet.lan_thu_in SET trang_thai='unknown',ket_thuc_luc=clock_timestamp() WHERE cong_viec_in_id=$1 AND trang_thai IN ('claimed','sending')",
    values,
  );
}

export function findCongViecInForUpdateForClaim(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT * FROM buffet.cong_viec_in WHERE trang_thai='queued' AND ($1::uuid[] IS NULL OR may_in_id=ANY($1)) ORDER BY tao_luc FOR UPDATE SKIP LOCKED LIMIT 1",
    values,
  );
}

export function updateCongViecInForClaim2(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "UPDATE buffet.cong_viec_in SET trang_thai='claimed',tac_nhan_nhan_viec_id=$2,het_han_nhan_viec_luc=clock_timestamp()+interval '2 minutes' WHERE ma_id=$1",
    values,
  );
}

export function insertLanThuInForClaim(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "INSERT INTO buffet.lan_thu_in(cong_viec_in_id,tac_nhan_in_id,lan_thu,trang_thai) SELECT $1,$2,COALESCE(max(lan_thu),0)+1,'claimed' FROM buffet.lan_thu_in WHERE cong_viec_in_id=$1 RETURNING ma_id,lan_thu",
    values,
  );
}

export function updateTacNhanInForClaim(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.tac_nhan_in SET truy_cap_gan_nhat_luc=clock_timestamp() WHERE ma_id=$1',
    values,
  );
}

export function findCongViecInForClaim(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1', values);
}

export function findCongViecInForUpdateForPrinting(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1 FOR UPDATE', values);
}

export function insertCongViecInForReprint(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    `INSERT INTO buffet.cong_viec_in(don_goi_mon_id,hoa_don_id,phien_ban_hoa_don,may_in_id,loai_tai_lieu,noi_dung_in_chup_luc_tao_json,nguoi_yeu_cau_id,la_in_lai,cong_viec_in_goc_id,ly_do_in_lai) VALUES($1,$2,$3,$4,$5,$6,$7,true,$8,$9) RETURNING ma_id,trang_thai`,
    values,
  );
}

export function updateCongViecInForSending(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "UPDATE buffet.cong_viec_in SET trang_thai='sending',bat_dau_gui_luc=clock_timestamp() WHERE ma_id=$1",
    values,
  );
}

export function updateLanThuInForSending(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "UPDATE buffet.lan_thu_in SET trang_thai='sending',xac_nhan_gui_luc=clock_timestamp() WHERE cong_viec_in_id=$1 AND trang_thai='claimed'",
    values,
  );
}

export function updateCongViecInForPrinting(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.cong_viec_in SET trang_thai=$2,ket_thuc_luc=clock_timestamp(),du_dieu_kien_thu_lai=$3 WHERE ma_id=$1',
    values,
  );
}

export function updateLanThuInForPrinting(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `UPDATE buffet.lan_thu_in SET trang_thai=$2,ket_thuc_luc=clock_timestamp(),so_byte_da_gui=$3,chi_tiet_loi_json=$4 WHERE cong_viec_in_id=$1 AND trang_thai IN ('claimed','sending')`,
    values,
  );
}
