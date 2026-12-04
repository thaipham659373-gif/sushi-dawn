-- Sushi Dawn: schema tieng Viet khong dau. Database sushi_management.
-- CHI chay tren database rong. Neu da co bang, dung npm run db:migrate.
BEGIN;
-- DDL tách từ schema-v2.sql. Hướng dẫn và giới hạn liên kết xem README.md.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS buffet;
CREATE TABLE buffet.tai_khoan (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ten_dang_nhap text NOT NULL,
    ten_hien_thi text NOT NULL,
    mat_khau_hash text NOT NULL,
    vai_tro text NOT NULL CHECK (vai_tro IN ('staff','manager')),
    dang_hoat_dong boolean NOT NULL DEFAULT true,
    khoa_luc timestamptz,
    nguoi_tao_id uuid REFERENCES buffet.tai_khoan(ma_id) ON DELETE RESTRICT,
    tao_luc timestamptz NOT NULL DEFAULT now(),
    cap_nhat_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT accounts_username_ck CHECK (ten_dang_nhap = lower(btrim(ten_dang_nhap)) AND char_length(ten_dang_nhap) BETWEEN 3 AND 80),
    CONSTRAINT accounts_display_name_ck CHECK (btrim(ten_hien_thi) <> ''),
    CONSTRAINT accounts_password_hash_ck CHECK (btrim(mat_khau_hash) <> ''),
    CONSTRAINT accounts_disabled_ck CHECK ((dang_hoat_dong AND khoa_luc IS NULL) OR (NOT dang_hoat_dong AND khoa_luc IS NOT NULL))
);
CREATE UNIQUE INDEX accounts_username_uq ON buffet.tai_khoan(ten_dang_nhap);
CREATE INDEX accounts_role_active_idx ON buffet.tai_khoan(vai_tro, dang_hoat_dong);
COMMENT ON TABLE buffet.tai_khoan IS 'Tài khoản riêng của nhân viên và quản lý; quản lý không được suy ra quyền thu/phục vụ.';

-- 02. Phien dang nhap noi bo; chi luu hash token, co the thu hoi.
CREATE TABLE buffet.phien_dang_nhap (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tai_khoan_id uuid NOT NULL REFERENCES buffet.tai_khoan(ma_id) ON DELETE RESTRICT,
    ma_bam_token bytea NOT NULL UNIQUE,
    tao_luc timestamptz NOT NULL DEFAULT now(),
    het_han_luc timestamptz NOT NULL,
    truy_cap_gan_nhat_luc timestamptz,
    thu_hoi_luc timestamptz,
    CONSTRAINT account_sessions_hash_ck CHECK (octet_length(ma_bam_token)=32),
    CONSTRAINT account_sessions_expiry_ck CHECK (het_han_luc > tao_luc),
    CONSTRAINT account_sessions_last_seen_ck CHECK (truy_cap_gan_nhat_luc IS NULL OR truy_cap_gan_nhat_luc >= tao_luc),
    CONSTRAINT account_sessions_revoked_ck CHECK (thu_hoi_luc IS NULL OR thu_hoi_luc >= tao_luc)
);
CREATE INDEX account_sessions_account_expiry_idx ON buffet.phien_dang_nhap(tai_khoan_id, het_han_luc DESC);
CREATE INDEX account_sessions_live_idx ON buffet.phien_dang_nhap(het_han_luc) WHERE thu_hoi_luc IS NULL;
COMMENT ON TABLE buffet.phien_dang_nhap IS 'Phiên đăng nhập nội bộ; lưu digest để không lộ token khi đọc database.';

-- 03. Ban an va ma QR cong khai; qr_key chi dinh ban, khong cap quyen goi mon.
CREATE TABLE buffet.phien_ban_chinh_sach (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ma_phien_ban text NOT NULL,
    ten text NOT NULL,
    trang_thai text NOT NULL DEFAULT 'draft' CHECK (trang_thai IN ('draft','published','retired')),
    tuoi_tre_em_duoi_muc smallint NOT NULL DEFAULT 12,
    phan_tram_gia_tre_em smallint NOT NULL DEFAULT 70,
    hieu_luc_tu_luc timestamptz NOT NULL,
    cong_bo_luc timestamptz,
    nguoi_tao_id uuid REFERENCES buffet.tai_khoan(ma_id) ON DELETE RESTRICT,
    tao_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT policy_versions_code_ck CHECK (btrim(ma_phien_ban)<>''),
    CONSTRAINT policy_versions_name_ck CHECK (btrim(ten)<>''),
    CONSTRAINT policy_versions_age_ck CHECK (tuoi_tre_em_duoi_muc BETWEEN 0 AND 17),
    CONSTRAINT policy_versions_percent_ck CHECK (phan_tram_gia_tre_em BETWEEN 0 AND 100),
    CONSTRAINT policy_versions_publish_ck CHECK ((trang_thai='draft' AND cong_bo_luc IS NULL) OR (trang_thai<>'draft' AND cong_bo_luc IS NOT NULL))
);
CREATE UNIQUE INDEX policy_versions_code_uq ON buffet.phien_ban_chinh_sach(ma_phien_ban);
CREATE INDEX policy_versions_effective_idx ON buffet.phien_ban_chinh_sach(trang_thai, hieu_luc_tu_luc DESC);
COMMENT ON TABLE buffet.phien_ban_chinh_sach IS 'Phiên bản cấu hình giá/ưu đãi; lượt dùng bản chụp chính sách tại lúc mở.';

-- 05. Muc gia theo loai goi/gia han, thoi luong va nhom tuoi.
CREATE TABLE buffet.muc_gia_chinh_sach (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    phien_ban_chinh_sach_id uuid NOT NULL REFERENCES buffet.phien_ban_chinh_sach(ma_id) ON DELETE RESTRICT,
    loai_muc_gia text NOT NULL CHECK (loai_muc_gia IN ('package','extension')),
    thoi_luong_phut smallint NOT NULL,
    nhom_tuoi text NOT NULL CHECK (nhom_tuoi IN ('adult','child')),
    so_tien_vnd bigint NOT NULL CHECK (so_tien_vnd >= 0),
    CONSTRAINT policy_rates_duration_ck CHECK ((loai_muc_gia='package' AND thoi_luong_phut IN (60,90)) OR (loai_muc_gia='extension' AND thoi_luong_phut IN (30,60)))
);
CREATE UNIQUE INDEX policy_rates_version_tuple_uq ON buffet.muc_gia_chinh_sach(phien_ban_chinh_sach_id,loai_muc_gia,thoi_luong_phut,nhom_tuoi);
CREATE INDEX policy_rates_version_idx ON buffet.muc_gia_chinh_sach(phien_ban_chinh_sach_id);
COMMENT ON TABLE buffet.muc_gia_chinh_sach IS 'Bảng giá chuẩn hóa; tiền dùng bigint đồng Việt Nam, không dùng số thực.';

-- 06. Khoang uu dai theo phien ban; dung khoang nua mo [starts_at, ends_at).
CREATE TABLE buffet.khuyen_mai_chinh_sach (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    phien_ban_chinh_sach_id uuid NOT NULL REFERENCES buffet.phien_ban_chinh_sach(ma_id) ON DELETE RESTRICT,
    ten text NOT NULL,
    khuyen_mai_bat_dau_luc timestamptz NOT NULL,
    khuyen_mai_ket_thuc_luc timestamptz NOT NULL,
    so_nguoi_toi_thieu integer NOT NULL DEFAULT 4,
    so_ve_mien integer NOT NULL DEFAULT 1,
    CONSTRAINT policy_promotions_name_ck CHECK (btrim(ten)<>''),
    CONSTRAINT policy_promotions_range_ck CHECK (khuyen_mai_ket_thuc_luc>khuyen_mai_bat_dau_luc),
    CONSTRAINT policy_promotions_counts_ck CHECK (so_nguoi_toi_thieu>0 AND so_ve_mien>0 AND so_ve_mien<=so_nguoi_toi_thieu),
    CONSTRAINT policy_promotions_current_rule_ck CHECK (so_nguoi_toi_thieu=4 AND so_ve_mien=1)
);
CREATE INDEX policy_promotions_window_idx ON buffet.khuyen_mai_chinh_sach(phien_ban_chinh_sach_id,khuyen_mai_bat_dau_luc,khuyen_mai_ket_thuc_luc);
COMMENT ON TABLE buffet.khuyen_mai_chinh_sach IS 'Khoảng ưu đãi; ngày lễ áp dụng khi mở lượt và đủ điều kiện người tham gia khi lập bill.';

-- 07. Nhom mon; ngung nhom khong xoa lich su.
CREATE TABLE buffet.nhom_mon (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ten text NOT NULL,
    thu_tu_hien_thi integer NOT NULL DEFAULT 0,
    dang_hoat_dong boolean NOT NULL DEFAULT true,
    tao_luc timestamptz NOT NULL DEFAULT now(),
    cap_nhat_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT menu_groups_name_ck CHECK (btrim(ten)<>''),
    CONSTRAINT menu_groups_sort_ck CHECK (thu_tu_hien_thi>=0)
);
CREATE UNIQUE INDEX menu_groups_active_name_uq ON buffet.nhom_mon(lower(ten)) WHERE dang_hoat_dong;
CREATE INDEX menu_groups_listing_idx ON buffet.nhom_mon(dang_hoat_dong,thu_tu_hien_thi,ten);
COMMENT ON TABLE buffet.nhom_mon IS 'Nhóm thực đơn; active=false ẩn nhóm nhưng giữ liên kết của món và đơn cũ.';

-- 08. Mon sushi; anh tuy chon, portion_spec va version la bo sung v2.
CREATE TABLE buffet.mon_an (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nhom_mon_id uuid NOT NULL REFERENCES buffet.nhom_mon(ma_id) ON DELETE RESTRICT,
    ten text NOT NULL,
    mo_ta text,
    khoa_luu_tru_anh text,
    don_vi_phan text NOT NULL DEFAULT 'phần',
    quy_cach_phan text NOT NULL,
    phien_ban_noi_dung bigint NOT NULL DEFAULT 1,
    con_mon boolean NOT NULL DEFAULT true,
    dang_hoat_dong boolean NOT NULL DEFAULT true,
    thu_tu_hien_thi integer NOT NULL DEFAULT 0,
    nguoi_cap_nhat_id uuid REFERENCES buffet.tai_khoan(ma_id) ON DELETE RESTRICT,
    tao_luc timestamptz NOT NULL DEFAULT now(),
    cap_nhat_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT menu_dishes_name_ck CHECK (btrim(ten)<>''),
    CONSTRAINT menu_dishes_unit_ck CHECK (don_vi_phan='phần'),
    CONSTRAINT menu_dishes_portion_spec_ck CHECK (btrim(quy_cach_phan)<>''),
    CONSTRAINT menu_dishes_version_ck CHECK (phien_ban_noi_dung>0),
    CONSTRAINT menu_dishes_sort_ck CHECK (thu_tu_hien_thi>=0),
    CONSTRAINT menu_dishes_image_ck CHECK (khoa_luu_tru_anh IS NULL OR btrim(khoa_luu_tru_anh)<>'')
);
CREATE INDEX menu_dishes_group_listing_idx ON buffet.mon_an(nhom_mon_id,dang_hoat_dong,thu_tu_hien_thi,ten);
CREATE INDEX menu_dishes_available_idx ON buffet.mon_an(con_mon) WHERE dang_hoat_dong;
CREATE INDEX menu_dishes_updated_by_idx ON buffet.mon_an(nguoi_cap_nhat_id) WHERE nguoi_cap_nhat_id IS NOT NULL;
COMMENT ON TABLE buffet.mon_an IS 'Món buffet; active là ngừng bán, available là còn/hết tạm; đơn giữ snapshot để bảo toàn lịch sử.';

-- 09. Tai khoan nhan chuyen khoan; thong tin nhay cam chi API noi bo duoc doc.
CREATE INDEX policy_promotions_version_window_idx ON buffet.khuyen_mai_chinh_sach(phien_ban_chinh_sach_id,khuyen_mai_bat_dau_luc,khuyen_mai_ket_thuc_luc);

CREATE TABLE buffet.bien_nhan_api (pham_vi text PRIMARY KEY,ma_bam_yeu_cau bytea NOT NULL CHECK(octet_length(ma_bam_yeu_cau)=32),phan_hoi_json jsonb NOT NULL,tao_luc timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.api_migrations(name text PRIMARY KEY,sha256 text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now());
INSERT INTO public.api_migrations(name,sha256) VALUES('001_source.sql','bf1762ab48f04449cd8b9914bc7a0d0490d243e797dbbe88111cdbe9a3311924');
INSERT INTO public.api_migrations(name,sha256) VALUES('002_api_receipts.sql','9da28ea2e61e02ed5f1b1daabaab904fa97fdf19610f253a73a3a8e0e8ec2dcc');
INSERT INTO public.api_migrations(name,sha256) VALUES('005_vietnamese_identifiers.sql','f4164a7245da5613c8c3d9e5cd1cb6e4743029b1a81e97cdb4de4514d4cf9993');
COMMIT;
