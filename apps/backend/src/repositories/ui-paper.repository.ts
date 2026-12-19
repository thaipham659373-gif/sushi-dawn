/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/ui-paper.repository.ts
 * Vai trò: Các câu SQL phục vụ đối chiếu giấy và biên nhận.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: findDoiChieuGiayForUiPaper, findLuotBuffetForUiPaper, lockDatabaseForUiPaper, insertDoiChieuGiayForUiPaper, findMonAnForUiPaper (và các hàm bên dưới).
 */
import type { Connection } from '../models/database.js';
import type { Visit } from '../models/visit.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function findDoiChieuGiayForUiPaper(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.doi_chieu_giay WHERE ma_doi_chieu=$1', values);
}

export function findLuotBuffetForUiPaper(connection: Connection, values: unknown[] = []) {
  return one<Visit>(connection, 'SELECT * FROM buffet.luot_buffet WHERE ma_id=$1', values);
}

export function lockDatabaseForUiPaper(connection: Connection, values: unknown[] = []) {
  return connection.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', values);
}

export function insertDoiChieuGiayForUiPaper(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "INSERT INTO buffet.doi_chieu_giay(ma_doi_chieu,nhan_vien_id,loai_lenh,noi_dung_hash,khoa_chong_lap,trang_thai,thuc_te_luc,ly_do) VALUES($1,$2,$3,$4,$5,'processing',$6,$7)",
    values,
  );
}

export function findMonAnForUiPaper(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT ma_id FROM buffet.mon_an WHERE ma_id=$1', values);
}

export function insertDonGoiMonForUiPaper(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    "INSERT INTO buffet.don_goi_mon(luot_buffet_id,nhan_vien_nhap_id,nguon_ghi_nhan,ma_doi_chieu_giay,ghi_chu,nhan_don_luc) VALUES($1,$2,'paper',$3,$4,$5) RETURNING *",
    values,
  );
}

export function insertChiTietDonMonForUiPaper(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'INSERT INTO buffet.chi_tiet_don_mon(don_goi_mon_id,luot_buffet_id,mon_an_id,so_dong,ten_mon_chup_luc_dat,quy_cach_phan_chup_luc_dat,phien_ban_noi_dung_chup_luc_dat,so_phan_khach_dat,ghi_chu) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    values,
  );
}

export function updateDoiChieuGiayForUiPaper(connection: Connection, values: unknown[] = []) {
  return connection.query(
    "UPDATE buffet.doi_chieu_giay SET trang_thai='completed',ket_qua_json=$2 WHERE ma_doi_chieu=$1",
    values,
  );
}
