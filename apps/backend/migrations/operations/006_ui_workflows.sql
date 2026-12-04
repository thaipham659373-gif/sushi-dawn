CREATE TABLE buffet.yeu_cau_ho_tro (
 ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),luot_buffet_id uuid NOT NULL REFERENCES buffet.luot_buffet(ma_id),
 phien_thiet_bi_id uuid NOT NULL REFERENCES buffet.phien_thiet_bi(ma_id),trang_thai text NOT NULL DEFAULT 'pending' CHECK(trang_thai IN ('pending','accepted','completed')),
 tao_luc timestamptz NOT NULL DEFAULT clock_timestamp(),tiep_nhan_luc timestamptz,nguoi_tiep_nhan_id uuid,
 hoan_tat_luc timestamptz,nguoi_hoan_tat_id uuid,ghi_chu text
);
CREATE UNIQUE INDEX ho_tro_mot_yeu_cau_dang_cho ON buffet.yeu_cau_ho_tro(luot_buffet_id) WHERE trang_thai IN ('pending','accepted');
CREATE TABLE buffet.doi_chieu_ket_qua_in (
 ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),cong_viec_in_id uuid NOT NULL REFERENCES buffet.cong_viec_in(ma_id),
 ket_qua text NOT NULL CHECK(ket_qua IN ('printed','not_printed')),ly_do text NOT NULL,nhan_vien_id uuid NOT NULL,ghi_nhan_luc timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE buffet.doi_chieu_giay (
 ma_doi_chieu text PRIMARY KEY,nhan_vien_id uuid NOT NULL,loai_lenh text NOT NULL,noi_dung_hash bytea NOT NULL,
 khoa_chong_lap uuid NOT NULL,trang_thai text NOT NULL CHECK(trang_thai IN ('processing','completed')),
 thuc_te_luc timestamptz NOT NULL,ly_do text NOT NULL,ket_qua_json jsonb,tao_luc timestamptz NOT NULL DEFAULT clock_timestamp()
);
