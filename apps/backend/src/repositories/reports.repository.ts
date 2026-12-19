/**
 * GHI CHÚ ĐỌC MÃ — src/repositories/reports.repository.ts
 * Vai trò: Các câu SQL phục vụ dữ liệu tổng hợp báo cáo.
 * Luồng: Service truyền connection và tham số → hàm chọn câu SQL → one() lấy một dòng hoặc query() lấy kết quả → trả dữ liệu cho service.
 * Lưu ý: Dùng đúng connection được truyền vào để giữ transaction/khóa; repository không tự mở pool.
 * Điểm đọc: listKhoanThanhToanHieuLucForCashFlow, listLuotBuffetForGuestReport, listHoaDonForRevenue, listLuotBuffetForVisitReport, listHieuChinhLuongGiaoForReports.
 */
import type { Connection } from '../models/database.js';

// Use the caller's connection so row locks and transaction boundaries stay intact.
export function listKhoanThanhToanHieuLucForCashFlow(
  connection: Connection,
  values: unknown[] = [],
) {
  return connection.query(
    `SELECT * FROM (
 SELECT p.ma_id,p.hoa_don_id,p.phuong_thuc,p.thuc_nhan_luc AS occurred_at,'payment'::text AS kind,p.so_tien_thuc_nhan_vnd::text AS received_vnd,p.tien_thua_vnd::text AS cash_change_vnd,p.so_tien_ap_dung_vnd::text AS applied_vnd,(p.so_tien_thuc_nhan_vnd-p.tien_thua_vnd)::text AS incoming_vnd,'0'::text AS outgoing_vnd FROM buffet.khoan_thanh_toan_hieu_luc p
 UNION ALL SELECT r.ma_id,p.hoa_don_id,p.phuong_thuc,r.thuc_hoan_luc,r.loai_hoan_tien,'0','0','0','0',r.so_tien_vnd::text FROM buffet.khoan_hoan_tien r JOIN buffet.khoan_thanh_toan p ON p.ma_id=r.khoan_thanh_toan_id
 ) m WHERE occurred_at >= $1::timestamptz AND occurred_at < $2::timestamptz ORDER BY occurred_at,ma_id LIMIT $3 OFFSET $4`,
    values,
  );
}

export function listLuotBuffetForGuestReport(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `SELECT ((v.mo_luc AT TIME ZONE 'Asia/Ho_Chi_Minh')-interval '9 hours')::date::text AS day,count(DISTINCT v.ma_id)::int AS visits,count(t.ma_id) FILTER(WHERE t.huy_hieu_luc IS NULL)::int AS participants,count(t.ma_id) FILTER(WHERE t.huy_hieu_luc IS NULL AND t.nhom_tuoi='adult')::int AS adults,count(t.ma_id) FILTER(WHERE t.huy_hieu_luc IS NULL AND t.nhom_tuoi='child')::int AS children FROM buffet.luot_buffet v LEFT JOIN buffet.ve_khach t ON t.luot_buffet_id=v.ma_id WHERE v.mo_luc >= $1::timestamptz AND v.mo_luc < $2::timestamptz GROUP BY day ORDER BY day LIMIT $3 OFFSET $4`,
    values,
  );
}

export function listHoaDonForRevenue(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `WITH movement AS (
 SELECT ((thu_du_luc AT TIME ZONE 'Asia/Ho_Chi_Minh')-interval '9 hours')::date AS day,tong_tien_phai_thu_vnd AS revenue,0::bigint AS incoming,0::bigint AS outgoing FROM buffet.hoa_don WHERE trang_thai='paid' AND thu_du_luc >= $1::timestamptz AND thu_du_luc < $2::timestamptz
 UNION ALL SELECT ((thuc_hoan_luc AT TIME ZONE 'Asia/Ho_Chi_Minh')-interval '9 hours')::date,-so_tien_vnd,0,0 FROM buffet.khoan_hoan_tien WHERE loai_hoan_tien='sale_reduction' AND thuc_hoan_luc >= $1::timestamptz AND thuc_hoan_luc < $2::timestamptz
 UNION ALL SELECT ((thuc_nhan_luc AT TIME ZONE 'Asia/Ho_Chi_Minh')-interval '9 hours')::date,0,so_tien_thuc_nhan_vnd-tien_thua_vnd,0 FROM buffet.khoan_thanh_toan_hieu_luc WHERE thuc_nhan_luc >= $1::timestamptz AND thuc_nhan_luc < $2::timestamptz
 UNION ALL SELECT ((thuc_hoan_luc AT TIME ZONE 'Asia/Ho_Chi_Minh')-interval '9 hours')::date,0,0,so_tien_vnd FROM buffet.khoan_hoan_tien WHERE thuc_hoan_luc >= $1::timestamptz AND thuc_hoan_luc < $2::timestamptz)
 SELECT day::text AS day,sum(revenue)::text AS revenue_vnd,sum(incoming)::text AS cash_in_vnd,sum(outgoing)::text AS cash_out_vnd FROM movement GROUP BY day ORDER BY day LIMIT $3 OFFSET $4`,
    values,
  );
}

export function listLuotBuffetForVisitReport(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `SELECT v.ma_id,v.ban_an_id,v.mo_luc,v.dong_luc,extract(epoch FROM (v.dong_luc-v.mo_luc))::int AS table_seconds,count(t.ma_id) FILTER(WHERE t.huy_hieu_luc IS NULL)::int AS participants FROM buffet.luot_buffet v LEFT JOIN buffet.ve_khach t ON t.luot_buffet_id=v.ma_id WHERE v.mo_luc >= $1::timestamptz AND v.mo_luc < $2::timestamptz GROUP BY v.ma_id ORDER BY v.mo_luc LIMIT $3 OFFSET $4`,
    values,
  );
}

export function listHieuChinhLuongGiaoForReports(connection: Connection, values: unknown[] = []) {
  return connection.query(
    `WITH effective AS (SELECT d.*,COALESCE((SELECT so_phan_sau FROM buffet.hieu_chinh_luong_giao sc WHERE sc.lan_giao_mon_id=d.ma_id ORDER BY lan_hieu_chinh DESC LIMIT 1),d.so_luong) AS effective_quantity FROM buffet.lan_giao_mon d)
 SELECT i.ma_id AS item_id,o.luot_buffet_id,i.ten_mon_chup_luc_dat,i.so_phan_khach_dat AS requested_quantity,i.so_phan_duyet AS approved_quantity,COALESCE(sum(d.effective_quantity),0)::int AS served_quantity,COALESCE((SELECT sum(e.so_luong) FROM buffet.phan_mon_bi_loai e WHERE e.chi_tiet_don_mon_id=i.ma_id),0)::int AS excluded_quantity,extract(epoch FROM (max(d.giao_luc)-o.nhan_don_luc))::int AS wait_seconds FROM buffet.chi_tiet_don_mon i JOIN buffet.don_goi_mon o ON o.ma_id=i.don_goi_mon_id LEFT JOIN effective d ON d.chi_tiet_don_mon_id=i.ma_id AND d.effective_quantity>0 WHERE o.nhan_don_luc >= $1::timestamptz AND o.nhan_don_luc < $2::timestamptz GROUP BY i.ma_id,o.nhan_don_luc,o.luot_buffet_id ORDER BY o.nhan_don_luc,i.ma_id LIMIT $3 OFFSET $4`,
    values,
  );
}
