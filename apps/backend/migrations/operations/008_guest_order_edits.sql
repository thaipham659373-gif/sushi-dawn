CREATE TABLE buffet.hieu_chinh_don_cho (
 ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 don_goi_mon_id uuid NOT NULL REFERENCES buffet.don_goi_mon(ma_id),
 phien_thiet_bi_id uuid NOT NULL REFERENCES buffet.phien_thiet_bi(ma_id),
 truoc_json jsonb NOT NULL, sau_json jsonb NOT NULL,
 ghi_nhan_luc timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX hieu_chinh_don_cho_don_idx ON buffet.hieu_chinh_don_cho(don_goi_mon_id,ghi_nhan_luc);
