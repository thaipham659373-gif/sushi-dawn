/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/ui-printing.repository.ts
 * Vai trò: Các câu SQL phục vụ công việc in và đối chiếu kết quả.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: listCongViecInForNV41, findCongViecInForNV42, listLanThuInForNV42, listDoiChieuKetQuaInForNV42, findCongViecInForNV43 (và các hàm bên dưới).
 */
import type { Connection } from '../models/database.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function listCongViecInForNV41(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT ma_id,don_goi_mon_id,hoa_don_id,phien_ban_hoa_don,loai_tai_lieu,trang_thai,tao_luc,ket_thuc_luc,du_dieu_kien_thu_lai,la_in_lai FROM buffet.cong_viec_in WHERE ($1::text IS NULL OR trang_thai=$1) AND ($2::text IS NULL OR loai_tai_lieu=$2) ORDER BY tao_luc DESC,ma_id LIMIT $3 OFFSET $4',
    values,
  );
}

export function findCongViecInForNV42(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1', values);
}

export function listLanThuInForNV42(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.lan_thu_in WHERE cong_viec_in_id=$1 ORDER BY lan_thu',
    values,
  );
}

export function listDoiChieuKetQuaInForNV42(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT * FROM buffet.doi_chieu_ket_qua_in WHERE cong_viec_in_id=$1 ORDER BY ghi_nhan_luc',
    values,
  );
}

export function findCongViecInForNV43(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT trang_thai FROM buffet.cong_viec_in WHERE ma_id=$1', values);
}

export function findCongViecInForUpdateForNV44(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1 FOR UPDATE', values);
}

export function updateLanThuInForNV44(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "UPDATE buffet.lan_thu_in SET trang_thai='unknown',ket_thuc_luc=clock_timestamp() WHERE cong_viec_in_id=$1 AND trang_thai IN ('claimed','sending')",
    values,
  );
}

export function insertDoiChieuKetQuaInForNV44(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'INSERT INTO buffet.doi_chieu_ket_qua_in(cong_viec_in_id,ket_qua,ly_do,nhan_vien_id) VALUES($1,$2,$3,$4)',
    values,
  );
}

export function updateCongViecInForNV44(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'UPDATE buffet.cong_viec_in SET trang_thai=$2,du_dieu_kien_thu_lai=$3,ket_thuc_luc=clock_timestamp() WHERE ma_id=$1 RETURNING ma_id,trang_thai',
    values,
  );
}

export function updateTacNhanInForIN01(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'UPDATE buffet.tac_nhan_in SET truy_cap_gan_nhat_luc=clock_timestamp() WHERE ma_id=$1',
    values,
  );
}

export function findLanThuInForUiPrinting(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.lan_thu_in WHERE ma_id=$1', values);
}

export function findLanThuInForIN03(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "SELECT * FROM buffet.lan_thu_in WHERE cong_viec_in_id=$1 AND tac_nhan_in_id=$2 AND trang_thai IN ('claimed','sending') ORDER BY lan_thu DESC LIMIT 1",
    values,
  );
}

export function updateCongViecInForIN04(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "UPDATE buffet.cong_viec_in SET het_han_nhan_viec_luc=clock_timestamp()+interval '2 minutes' WHERE ma_id=$1",
    values,
  );
}
