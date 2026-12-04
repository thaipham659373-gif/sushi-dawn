CREATE TABLE buffet.hang_doi_cap_nhat_mon (
 ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),mon_an_id uuid NOT NULL,con_mon boolean NOT NULL,
 nhan_vien_id uuid NOT NULL,tao_luc timestamptz NOT NULL DEFAULT clock_timestamp(),da_chuyen boolean NOT NULL DEFAULT false
);
CREATE INDEX cap_nhat_mon_chua_chuyen ON buffet.hang_doi_cap_nhat_mon(tao_luc) WHERE NOT da_chuyen;
