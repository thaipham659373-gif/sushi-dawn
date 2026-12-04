-- Sushi Dawn: schema tieng Viet khong dau. Database sushi_finance.
-- CHI chay tren database rong. Neu da co bang, dung npm run db:migrate.
BEGIN;
-- DDL tách từ schema-v2.sql. Hướng dẫn và giới hạn liên kết xem README.md.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS buffet;
CREATE TABLE buffet.tai_khoan_nhan_tien (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ten_ngan_hang text NOT NULL,
    so_tai_khoan text NOT NULL,
    chu_tai_khoan text NOT NULL,
    dang_hoat_dong boolean NOT NULL DEFAULT true,
    tao_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT bank_accounts_fields_ck CHECK (btrim(ten_ngan_hang)<>'' AND btrim(so_tai_khoan)<>'' AND btrim(chu_tai_khoan)<>'')
);
CREATE UNIQUE INDEX bank_accounts_number_uq ON buffet.tai_khoan_nhan_tien(ten_ngan_hang,so_tai_khoan);
CREATE INDEX bank_accounts_active_idx ON buffet.tai_khoan_nhan_tien(dang_hoat_dong);
COMMENT ON TABLE buffet.tai_khoan_nhan_tien IS 'Tài khoản nhận của quán; không điền dữ liệu giả, giới hạn quyền đọc ở backend.';

-- 10. Luot buffet tai ban; mot ban toi da mot visit open.
CREATE TABLE buffet.hoa_don (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    luot_buffet_id uuid NOT NULL UNIQUE ,
    ma_hoa_don text NOT NULL UNIQUE,
    trang_thai text NOT NULL DEFAULT 'draft' CHECK (trang_thai IN ('draft','checkout','paid')),
    phien_ban_chot_bill integer NOT NULL DEFAULT 0,
    tong_tien_phai_thu_vnd bigint NOT NULL DEFAULT 0,
    anh_chup_cach_tinh_gia_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    phuong_thuc_thanh_toan text CHECK (phuong_thuc_thanh_toan IN ('cash','bank_transfer')),
    chot_bill_luc timestamptz,
    nguoi_chot_bill_id uuid ,
    thu_du_luc timestamptz,
    nguoi_xac_nhan_thu_du_id uuid ,
    tai_khoan_nhan_tien_id uuid REFERENCES buffet.tai_khoan_nhan_tien(ma_id) ON DELETE RESTRICT,
    anh_chup_tai_khoan_nhan_json jsonb,
    tao_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT invoices_code_ck CHECK (btrim(ma_hoa_don)<>''),
    CONSTRAINT invoices_revision_ck CHECK (phien_ban_chot_bill>=0),
    CONSTRAINT invoices_total_ck CHECK (tong_tien_phai_thu_vnd>=0),
    CONSTRAINT invoices_snapshot_ck CHECK (jsonb_typeof(anh_chup_cach_tinh_gia_json)='object' AND (anh_chup_tai_khoan_nhan_json IS NULL OR jsonb_typeof(anh_chup_tai_khoan_nhan_json)='object')),
    CONSTRAINT invoices_checkout_ck CHECK ((trang_thai='draft' AND chot_bill_luc IS NULL AND nguoi_chot_bill_id IS NULL AND thu_du_luc IS NULL AND nguoi_xac_nhan_thu_du_id IS NULL) OR (trang_thai IN ('checkout','paid') AND chot_bill_luc IS NOT NULL AND nguoi_chot_bill_id IS NOT NULL AND phien_ban_chot_bill>0)),
    CONSTRAINT invoices_paid_ck CHECK ((trang_thai='paid' AND thu_du_luc IS NOT NULL AND nguoi_xac_nhan_thu_du_id IS NOT NULL) OR (trang_thai<>'paid' AND thu_du_luc IS NULL AND nguoi_xac_nhan_thu_du_id IS NULL)),
    CONSTRAINT invoices_method_bank_ck CHECK ((phuong_thuc_thanh_toan='bank_transfer' AND tai_khoan_nhan_tien_id IS NOT NULL AND anh_chup_tai_khoan_nhan_json IS NOT NULL) OR (phuong_thuc_thanh_toan IS DISTINCT FROM 'bank_transfer' AND tai_khoan_nhan_tien_id IS NULL AND anh_chup_tai_khoan_nhan_json IS NULL)),
    CONSTRAINT invoices_id_visit_uq UNIQUE(ma_id,luot_buffet_id),
    CONSTRAINT invoices_id_revision_uq UNIQUE(ma_id,phien_ban_chot_bill)
);
CREATE INDEX invoices_status_created_idx ON buffet.hoa_don(trang_thai,tao_luc DESC);
CREATE INDEX invoices_paid_at_idx ON buffet.hoa_don(thu_du_luc) WHERE trang_thai='paid';
COMMENT ON TABLE buffet.hoa_don IS 'Bill duy nhất mỗi lượt; QR tạm tính là print job, không phải trạng thái đã thu.';

-- 25. Cac khoan tinh tien cua bill theo revision.
CREATE TABLE buffet.chi_tiet_hoa_don (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    hoa_don_id uuid NOT NULL REFERENCES buffet.hoa_don(ma_id) ON DELETE RESTRICT,
    luot_buffet_id uuid NOT NULL ,
    phien_ban_chot_bill integer NOT NULL,
    ve_khach_id uuid ,
    loai_khoan_tinh text NOT NULL CHECK (loai_khoan_tinh IN ('package','upgrade','extension','holiday_discount','adjustment')),
    mo_ta text NOT NULL,
    so_luong integer NOT NULL DEFAULT 1,
    so_tien_vnd bigint NOT NULL,
    doi_tuong_nguon_id uuid,
    tao_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT invoice_items_invoice_visit_fk FOREIGN KEY(hoa_don_id,luot_buffet_id) REFERENCES buffet.hoa_don(ma_id,luot_buffet_id) ON DELETE RESTRICT,
    CONSTRAINT invoice_items_revision_ck CHECK (phien_ban_chot_bill>0 AND so_luong>0),
    CONSTRAINT invoice_items_description_ck CHECK (btrim(mo_ta)<>''),
    CONSTRAINT invoice_items_amount_ck CHECK ((loai_khoan_tinh='holiday_discount' AND so_tien_vnd<=0) OR (loai_khoan_tinh<>'holiday_discount' AND so_tien_vnd>=0))
);
CREATE INDEX invoice_items_revision_idx ON buffet.chi_tiet_hoa_don(hoa_don_id,phien_ban_chot_bill);
CREATE INDEX invoice_items_ticket_idx ON buffet.chi_tiet_hoa_don(ve_khach_id) WHERE ve_khach_id IS NOT NULL;
CREATE INDEX invoice_items_kind_idx ON buffet.chi_tiet_hoa_don(hoa_don_id,loai_khoan_tinh);
COMMENT ON TABLE buffet.chi_tiet_hoa_don IS 'Các dòng giá vé/nâng/gia hạn/ưu đãi của một lần chốt; tổng bill phải đối chiếu trong transaction.';

-- 26. Su kien checkout/thu bill; audit chot lai va huy chot.
CREATE TABLE buffet.su_kien_hoa_don (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    hoa_don_id uuid NOT NULL REFERENCES buffet.hoa_don(ma_id) ON DELETE RESTRICT,
    phien_ban_chot_bill integer NOT NULL,
    loai_su_kien text NOT NULL CHECK (loai_su_kien IN ('checkout','checkout_cancelled','payment_recorded','paid_in_full','adjustment')),
    chi_tiet_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    nhan_vien_id uuid NOT NULL ,
    xay_ra_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT invoice_events_revision_ck CHECK (phien_ban_chot_bill>=0),
    CONSTRAINT invoice_events_detail_ck CHECK (jsonb_typeof(chi_tiet_json)='object')
);
CREATE INDEX invoice_events_invoice_idx ON buffet.su_kien_hoa_don(hoa_don_id,xay_ra_luc);
CREATE INDEX invoice_events_staff_idx ON buffet.su_kien_hoa_don(nhan_vien_id,xay_ra_luc DESC);
COMMENT ON TABLE buffet.su_kien_hoa_don IS 'Lịch sử trạng thái bill; không xóa dấu đã chốt/đã thu khi hoàn tiền.';

-- 27. Khoan tien da xac minh nhan; tien nhan, tien thua va tien ap dung tach rieng.
CREATE TABLE buffet.khoan_thanh_toan (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    hoa_don_id uuid NOT NULL REFERENCES buffet.hoa_don(ma_id) ON DELETE RESTRICT,
    phien_ban_chot_bill integer NOT NULL,
    phuong_thuc text NOT NULL CHECK (phuong_thuc IN ('cash','bank_transfer')),
    so_tien_thuc_nhan_vnd bigint NOT NULL CHECK (so_tien_thuc_nhan_vnd>0),
    tien_thua_vnd bigint NOT NULL DEFAULT 0 CHECK (tien_thua_vnd>=0),
    so_tien_ap_dung_vnd bigint NOT NULL CHECK (so_tien_ap_dung_vnd>0),
    tai_khoan_nhan_tien_id uuid REFERENCES buffet.tai_khoan_nhan_tien(ma_id) ON DELETE RESTRICT,
    ma_giao_dich_ngan_hang text,
    thuc_nhan_luc timestamptz NOT NULL,
    xac_nhan_luc timestamptz NOT NULL DEFAULT now(),
    nguoi_xac_nhan_id uuid NOT NULL ,
    nguon_ghi_nhan text NOT NULL DEFAULT 'live' CHECK (nguon_ghi_nhan IN ('live','paper')),
    ma_doi_chieu_giay text,
    ghi_nhan_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT payments_cash_equation_ck CHECK ((phuong_thuc='cash' AND tien_thua_vnd=so_tien_thuc_nhan_vnd-so_tien_ap_dung_vnd AND tai_khoan_nhan_tien_id IS NULL AND ma_giao_dich_ngan_hang IS NULL) OR (phuong_thuc='bank_transfer' AND tien_thua_vnd=0 AND so_tien_thuc_nhan_vnd>=so_tien_ap_dung_vnd AND tai_khoan_nhan_tien_id IS NOT NULL AND btrim(ma_giao_dich_ngan_hang)<>'')),
    CONSTRAINT payments_revision_ck CHECK (phien_ban_chot_bill>0),
    CONSTRAINT payments_origin_ck CHECK ((nguon_ghi_nhan='live' AND ma_doi_chieu_giay IS NULL) OR (nguon_ghi_nhan='paper' AND btrim(ma_doi_chieu_giay)<>'')),
    CONSTRAINT payments_offline_reference_uq UNIQUE(ma_doi_chieu_giay),
    CONSTRAINT payments_id_invoice_uq UNIQUE(ma_id,hoa_don_id)
);
CREATE UNIQUE INDEX payments_bank_reference_uq ON buffet.khoan_thanh_toan(tai_khoan_nhan_tien_id,ma_giao_dich_ngan_hang) WHERE tai_khoan_nhan_tien_id IS NOT NULL;
CREATE INDEX payments_invoice_idx ON buffet.khoan_thanh_toan(hoa_don_id,xac_nhan_luc);
CREATE INDEX payments_confirmed_by_idx ON buffet.khoan_thanh_toan(nguoi_xac_nhan_id,xac_nhan_luc DESC);
COMMENT ON TABLE buffet.khoan_thanh_toan IS 'Khoản nhận đã xác minh; chuyển khoản do nhân viên đối chiếu, không suy ra từ ảnh.';

-- 28. Tien hoan that; loai hoan tach tien thua va giam doanh thu.
CREATE TABLE buffet.khoan_hoan_tien (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    khoan_thanh_toan_id uuid NOT NULL REFERENCES buffet.khoan_thanh_toan(ma_id) ON DELETE RESTRICT,
    hoa_don_id uuid NOT NULL REFERENCES buffet.hoa_don(ma_id) ON DELETE RESTRICT,
    phuong_thuc text NOT NULL CHECK (phuong_thuc IN ('cash','bank_transfer')),
    loai_hoan_tien text NOT NULL CHECK (loai_hoan_tien IN ('excess_change','sale_reduction')),
    so_tien_vnd bigint NOT NULL CHECK (so_tien_vnd>0),
    ly_do text NOT NULL,
    tai_khoan_nhan_tien_id uuid REFERENCES buffet.tai_khoan_nhan_tien(ma_id) ON DELETE RESTRICT,
    ma_giao_dich_ngan_hang text,
    thuc_hoan_luc timestamptz NOT NULL,
    nguoi_hoan_id uuid NOT NULL ,
    nguon_ghi_nhan text NOT NULL DEFAULT 'live' CHECK (nguon_ghi_nhan IN ('live','paper')),
    ma_doi_chieu_giay text UNIQUE,
    ghi_nhan_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT refunds_reason_ck CHECK (btrim(ly_do)<>''),
    CONSTRAINT refunds_bank_ck CHECK ((phuong_thuc='bank_transfer' AND tai_khoan_nhan_tien_id IS NOT NULL AND btrim(ma_giao_dich_ngan_hang)<>'') OR (phuong_thuc='cash' AND tai_khoan_nhan_tien_id IS NULL AND ma_giao_dich_ngan_hang IS NULL)),
    CONSTRAINT refunds_origin_ck CHECK ((nguon_ghi_nhan='live' AND ma_doi_chieu_giay IS NULL) OR (nguon_ghi_nhan='paper' AND btrim(ma_doi_chieu_giay)<>'')),
    CONSTRAINT refunds_id_invoice_uq UNIQUE(ma_id,hoa_don_id)
);
CREATE UNIQUE INDEX refunds_bank_reference_uq ON buffet.khoan_hoan_tien(tai_khoan_nhan_tien_id,ma_giao_dich_ngan_hang) WHERE tai_khoan_nhan_tien_id IS NOT NULL;
CREATE INDEX refunds_payment_idx ON buffet.khoan_hoan_tien(khoan_thanh_toan_id,thuc_hoan_luc);
CREATE INDEX refunds_invoice_idx ON buffet.khoan_hoan_tien(hoa_don_id,thuc_hoan_luc);
CREATE INDEX refunds_refunded_by_idx ON buffet.khoan_hoan_tien(nguoi_hoan_id,thuc_hoan_luc DESC);
COMMENT ON TABLE buffet.khoan_hoan_tien IS 'Tiền thực hoàn, liên kết payment gốc; sale_reduction mới làm giảm doanh thu tại ngày hoàn.';

-- 29. Sua so lieu ghi nhan payment; khong phai giao dich nhan/hoan tien moi.
CREATE TABLE buffet.hieu_chinh_khoan_thanh_toan (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    khoan_thanh_toan_id uuid NOT NULL REFERENCES buffet.khoan_thanh_toan(ma_id) ON DELETE RESTRICT,
    hoa_don_id uuid NOT NULL REFERENCES buffet.hoa_don(ma_id) ON DELETE RESTRICT,
    phuong_thuc text NOT NULL CHECK (phuong_thuc IN ('cash','bank_transfer')),
    lan_hieu_chinh integer NOT NULL,
    tien_nhan_truoc_vnd bigint NOT NULL CHECK (tien_nhan_truoc_vnd>=0),
    tien_nhan_sau_vnd bigint NOT NULL CHECK (tien_nhan_sau_vnd>=0),
    tien_thua_truoc_vnd bigint NOT NULL CHECK (tien_thua_truoc_vnd>=0),
    tien_thua_sau_vnd bigint NOT NULL CHECK (tien_thua_sau_vnd>=0),
    tien_ap_dung_truoc_vnd bigint NOT NULL CHECK (tien_ap_dung_truoc_vnd>=0),
    tien_ap_dung_sau_vnd bigint NOT NULL CHECK (tien_ap_dung_sau_vnd>=0),
    chi_tiet_truoc_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    chi_tiet_sau_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    ly_do text NOT NULL,
    nhan_vien_id uuid NOT NULL ,
    ghi_nhan_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT payment_corrections_seq_ck CHECK (lan_hieu_chinh>0),
    CONSTRAINT payment_corrections_reason_ck CHECK (btrim(ly_do)<>''),
    CONSTRAINT payment_corrections_json_ck CHECK (jsonb_typeof(chi_tiet_truoc_json)='object' AND jsonb_typeof(chi_tiet_sau_json)='object'),
    CONSTRAINT payment_corrections_equation_ck CHECK ((phuong_thuc='cash' AND tien_nhan_sau_vnd=tien_ap_dung_sau_vnd+tien_thua_sau_vnd) OR (phuong_thuc='bank_transfer' AND tien_thua_sau_vnd=0 AND tien_nhan_sau_vnd>=tien_ap_dung_sau_vnd)),
    CONSTRAINT payment_corrections_changed_ck CHECK (ROW(tien_nhan_truoc_vnd,tien_thua_truoc_vnd,tien_ap_dung_truoc_vnd,chi_tiet_truoc_json) IS DISTINCT FROM ROW(tien_nhan_sau_vnd,tien_thua_sau_vnd,tien_ap_dung_sau_vnd,chi_tiet_sau_json))
);
CREATE UNIQUE INDEX payment_corrections_seq_uq ON buffet.hieu_chinh_khoan_thanh_toan(khoan_thanh_toan_id,lan_hieu_chinh);
CREATE INDEX payment_corrections_invoice_idx ON buffet.hieu_chinh_khoan_thanh_toan(hoa_don_id,ghi_nhan_luc DESC);
CREATE INDEX payment_corrections_staff_idx ON buffet.hieu_chinh_khoan_thanh_toan(nhan_vien_id,ghi_nhan_luc DESC);
COMMENT ON TABLE buffet.hieu_chinh_khoan_thanh_toan IS 'Snapshot trước/sau của lỗi nhập payment; tiền thực chuyển phải có refunds/payments riêng.';

-- 30. Metadata chung cho anh rieng cua payment hoac refund.
CREATE TABLE buffet.tep_chung_tu (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    khoan_thanh_toan_id uuid REFERENCES buffet.khoan_thanh_toan(ma_id) ON DELETE RESTRICT,
    khoan_hoan_tien_id uuid REFERENCES buffet.khoan_hoan_tien(ma_id) ON DELETE RESTRICT,
    khoa_luu_tru_rieng text NOT NULL UNIQUE,
    loai_tap_tin text NOT NULL CHECK (loai_tap_tin IN ('image/jpeg','image/png','image/webp')),
    kich_thuoc_byte bigint NOT NULL CHECK (kich_thuoc_byte>0),
    ma_bam_sha256 bytea NOT NULL,
    nguoi_tai_len_id uuid NOT NULL ,
    tai_len_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT attachments_one_owner_ck CHECK ((khoan_thanh_toan_id IS NOT NULL)::integer + (khoan_hoan_tien_id IS NOT NULL)::integer = 1),
    CONSTRAINT attachments_storage_key_ck CHECK (btrim(khoa_luu_tru_rieng)<>''),
    CONSTRAINT attachments_sha_ck CHECK (octet_length(ma_bam_sha256)=32)
);
CREATE INDEX attachments_payment_idx ON buffet.tep_chung_tu(khoan_thanh_toan_id) WHERE khoan_thanh_toan_id IS NOT NULL;
CREATE INDEX attachments_refund_idx ON buffet.tep_chung_tu(khoan_hoan_tien_id) WHERE khoan_hoan_tien_id IS NOT NULL;
CREATE INDEX attachments_uploaded_by_idx ON buffet.tep_chung_tu(nguoi_tai_len_id,tai_len_luc DESC);
COMMENT ON TABLE buffet.tep_chung_tu IS 'Metadata ảnh chứng từ; tệp nằm ở storage riêng, khách không được nhận đường dẫn.';

-- 31. Cau hinh may in (LAN hoac mo phong).
ALTER TABLE buffet.khoan_thanh_toan
    ADD CONSTRAINT payments_invoice_revision_fk FOREIGN KEY(hoa_don_id,phien_ban_chot_bill) REFERENCES buffet.hoa_don(ma_id,phien_ban_chot_bill) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE buffet.khoan_hoan_tien
    ADD CONSTRAINT refunds_payment_invoice_fk FOREIGN KEY(khoan_thanh_toan_id,hoa_don_id) REFERENCES buffet.khoan_thanh_toan(ma_id,hoa_don_id) ON DELETE RESTRICT;
ALTER TABLE buffet.hieu_chinh_khoan_thanh_toan
    ADD CONSTRAINT payment_corrections_payment_invoice_fk FOREIGN KEY(khoan_thanh_toan_id,hoa_don_id) REFERENCES buffet.khoan_thanh_toan(ma_id,hoa_don_id) ON DELETE RESTRICT;
CREATE INDEX invoices_bank_account_idx ON buffet.hoa_don(tai_khoan_nhan_tien_id) WHERE tai_khoan_nhan_tien_id IS NOT NULL;
-- Doanh thu theo ngày: khoản đã áp dụng trừ hoàn tiền làm giảm doanh thu.
CREATE VIEW buffet.doanh_thu_theo_ngay AS
WITH movements AS (
    SELECT thuc_nhan_luc::date AS ngay_doanh_thu, so_tien_ap_dung_vnd AS so_tien_vnd FROM buffet.khoan_thanh_toan
    UNION ALL
    SELECT thuc_hoan_luc::date AS ngay_doanh_thu, -so_tien_vnd AS so_tien_vnd FROM buffet.khoan_hoan_tien WHERE loai_hoan_tien = 'sale_reduction'
)
SELECT ngay_doanh_thu, SUM(so_tien_vnd)::bigint AS doanh_thu_thuan_vnd FROM movements GROUP BY ngay_doanh_thu;

CREATE TABLE buffet.bien_nhan_api (pham_vi text PRIMARY KEY,ma_bam_yeu_cau bytea NOT NULL CHECK(octet_length(ma_bam_yeu_cau)=32),phan_hoi_json jsonb NOT NULL,tao_luc timestamptz NOT NULL DEFAULT now());
CREATE TABLE buffet.hang_doi_chuyen_in (
 ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 hoa_don_id uuid NOT NULL REFERENCES buffet.hoa_don(ma_id),
 phien_ban_hoa_don integer NOT NULL CHECK(phien_ban_hoa_don>0),
 may_in_id uuid NOT NULL,
 loai_tai_lieu text NOT NULL CHECK(loai_tai_lieu IN ('payment_provisional','payment_bill')),
 noi_dung_in_chup_luc_tao_json jsonb NOT NULL CHECK(jsonb_typeof(noi_dung_in_chup_luc_tao_json)='object'),
 nguoi_yeu_cau_id uuid NOT NULL,
 trang_thai text NOT NULL DEFAULT 'pending' CHECK(trang_thai IN ('pending','delivered')),
 tao_luc timestamptz NOT NULL DEFAULT now(),chuyen_luc timestamptz
);
CREATE INDEX print_outbox_pending_idx ON buffet.hang_doi_chuyen_in(tao_luc) WHERE trang_thai='pending';

-- Preserve the original payment; latest correction changes recorded received/change only.
CREATE VIEW buffet.khoan_thanh_toan_hieu_luc AS
SELECT p.ma_id,p.hoa_don_id,p.phien_ban_chot_bill,p.phuong_thuc,
 COALESCE(c.tien_nhan_sau_vnd,p.so_tien_thuc_nhan_vnd) AS so_tien_thuc_nhan_vnd,
 COALESCE(c.tien_thua_sau_vnd,p.tien_thua_vnd) AS tien_thua_vnd,
 COALESCE(c.tien_ap_dung_sau_vnd,p.so_tien_ap_dung_vnd) AS so_tien_ap_dung_vnd,
 p.tai_khoan_nhan_tien_id,p.ma_giao_dich_ngan_hang,p.thuc_nhan_luc,p.xac_nhan_luc,p.nguoi_xac_nhan_id,p.nguon_ghi_nhan,p.ma_doi_chieu_giay,p.ghi_nhan_luc
FROM buffet.khoan_thanh_toan p LEFT JOIN LATERAL (
 SELECT * FROM buffet.hieu_chinh_khoan_thanh_toan c WHERE c.khoan_thanh_toan_id=p.ma_id ORDER BY lan_hieu_chinh DESC LIMIT 1
) c ON true;

CREATE TABLE public.api_migrations(name text PRIMARY KEY,sha256 text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now());
INSERT INTO public.api_migrations(name,sha256) VALUES('001_source.sql','d44210fc491e491bcbef419154db8208806bf68d8eb7f72cae4b83318348776a');
INSERT INTO public.api_migrations(name,sha256) VALUES('002_api_receipts.sql','9da28ea2e61e02ed5f1b1daabaab904fa97fdf19610f253a73a3a8e0e8ec2dcc');
INSERT INTO public.api_migrations(name,sha256) VALUES('003_print_outbox.sql','f87b0427dd4692fc4d8e4c73bd0db0369bf9d312f5920e26b11b663e6c162709');
INSERT INTO public.api_migrations(name,sha256) VALUES('004_effective_payments.sql','14efa9dafde4273b128f295d55b684398b2ad0844ffea96e30676594a9bcc4bf');
INSERT INTO public.api_migrations(name,sha256) VALUES('005_vietnamese_identifiers.sql','a35e035da2ac71c8da206fd70c4ff221d62ecb9b236e466c0562dfd39f0b00f4');

-- 006_thanh_toan_ket_hop.sql
ALTER TABLE buffet.hoa_don
  DROP CONSTRAINT invoices_method_bank_ck,
  ADD CONSTRAINT invoices_bank_snapshot_ck CHECK (
    (tai_khoan_nhan_tien_id IS NULL) = (anh_chup_tai_khoan_nhan_json IS NULL)
  );
INSERT INTO public.api_migrations(name,sha256) VALUES('006_thanh_toan_ket_hop.sql','759be40fe05d916d14e233d38d119c5931ea79c4aca2a4fe16bada0def16a7d8');

-- 007_ma_bin_ngan_hang.sql
ALTER TABLE buffet.tai_khoan_nhan_tien
  ADD COLUMN ma_bin_ngan_hang text CHECK (ma_bin_ngan_hang ~ '^[0-9]{6}$');

UPDATE buffet.tai_khoan_nhan_tien
SET ma_bin_ngan_hang = '970436'
WHERE lower(btrim(ten_ngan_hang)) IN ('vietcombank', 'vcb', '970436');

UPDATE buffet.hoa_don
SET anh_chup_tai_khoan_nhan_json = anh_chup_tai_khoan_nhan_json || '{"bankBin":"970436"}'::jsonb
WHERE lower(btrim(anh_chup_tai_khoan_nhan_json->>'bankName')) IN ('vietcombank', 'vcb', '970436')
  AND NOT (anh_chup_tai_khoan_nhan_json ? 'bankBin');
INSERT INTO public.api_migrations(name,sha256) VALUES('007_ma_bin_ngan_hang.sql','99baa7baf4a0da56c164715ae770d6b0a38f9c1d85f18fe96451215c68eb39d7');
COMMIT;
