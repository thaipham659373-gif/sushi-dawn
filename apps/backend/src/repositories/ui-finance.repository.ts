/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/ui-finance.repository.ts
 * Vai trò: Các câu SQL phục vụ dữ liệu thanh toán và hóa đơn cho UI.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: findHoaDonForPaperPreview, findHoaDonForUiFinance, listKhoanHoanTienForKH08, findHoaDonForNV31, listTaiKhoanNhanTienForNV31 (và các hàm bên dưới).
 */
import type { Connection } from '../models/database.js';
import type { Invoice } from '../models/invoice.js';
import { one } from './database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function findHoaDonForPaperPreview(connection: Connection, values: unknown[] = []) {
  return one<Invoice>(connection, 'SELECT * FROM buffet.hoa_don WHERE ma_id=$1', values);
}

export function findHoaDonForUiFinance(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT luot_buffet_id FROM buffet.hoa_don WHERE ma_id=$1', values);
}

export function listKhoanHoanTienForKH08(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT loai_hoan_tien,so_tien_vnd,thuc_hoan_luc FROM buffet.khoan_hoan_tien WHERE hoa_don_id=$1 ORDER BY thuc_hoan_luc',
    values,
  );
}

export function findHoaDonForNV31(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id,phien_ban_chot_bill,phuong_thuc_thanh_toan,tai_khoan_nhan_tien_id FROM buffet.hoa_don WHERE luot_buffet_id=$1',
    values,
  );
}

export function listTaiKhoanNhanTienForNV31(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT ma_id,ten_ngan_hang,ma_bin_ngan_hang,so_tai_khoan,chu_tai_khoan FROM buffet.tai_khoan_nhan_tien WHERE dang_hoat_dong ORDER BY tao_luc',
    values,
  );
}

export function listHieuChinhKhoanThanhToanForNV31(connection: Connection, values: unknown[] = []) {
  return connection.query(
    'SELECT p.ma_id,p.phuong_thuc,p.so_tien_thuc_nhan_vnd,p.tien_thua_vnd,p.so_tien_ap_dung_vnd,p.thuc_nhan_luc,COALESCE((SELECT max(lan_hieu_chinh) FROM buffet.hieu_chinh_khoan_thanh_toan c WHERE c.khoan_thanh_toan_id=p.ma_id),0)::int AS correction_no FROM buffet.khoan_thanh_toan_hieu_luc p WHERE p.hoa_don_id=$1 ORDER BY p.thuc_nhan_luc',
    values,
  );
}

export function findMayInForNV35(connection: Connection, values: unknown[] = []) {
  return one(
    connection,
    'SELECT ma_id FROM buffet.may_in WHERE dang_hoat_dong ORDER BY tao_luc LIMIT 1',
    values,
  );
}

export function findKhoanThanhToanHieuLucForNV38(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT * FROM buffet.khoan_thanh_toan_hieu_luc WHERE ma_id=$1', values);
}

export function findKhoanThanhToanForNV39(connection: Connection, values: unknown[] = []) {
  return one(connection, 'SELECT phuong_thuc FROM buffet.khoan_thanh_toan WHERE ma_id=$1', values);
}
