-- Sushi Dawn: schema tieng Viet khong dau. Database sushi_operations.
-- CHI chay tren database rong. Neu da co bang, dung npm run db:migrate.
BEGIN;
-- DDL tách từ schema-v2.sql. Hướng dẫn và giới hạn liên kết xem README.md.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS buffet;
CREATE TABLE buffet.ban_an (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ma text NOT NULL,
    ten_ban text NOT NULL,
    khoa_qr_ban uuid NOT NULL DEFAULT gen_random_uuid(),
    dang_hoat_dong boolean NOT NULL DEFAULT true,
    tao_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT dining_tables_code_ck CHECK (btrim(ma)<>''),
    CONSTRAINT dining_tables_label_ck CHECK (btrim(ten_ban)<>'')
);
CREATE UNIQUE INDEX dining_tables_code_uq ON buffet.ban_an(ma);
CREATE UNIQUE INDEX dining_tables_qr_key_uq ON buffet.ban_an(khoa_qr_ban);
CREATE INDEX dining_tables_active_idx ON buffet.ban_an(dang_hoat_dong, ma);
COMMENT ON TABLE buffet.ban_an IS 'Danh mục bàn; QR cố định chỉ nhận diện bàn, quyền truy cập cần phiên thiết bị riêng.';

-- 04. Phien ban chinh sach gia; visit giu snapshot de thay doi moi khong doi luot cu.
CREATE TABLE buffet.luot_buffet (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ban_an_id uuid NOT NULL REFERENCES buffet.ban_an(ma_id) ON DELETE RESTRICT,
    phien_ban_chinh_sach_id uuid NOT NULL ,
    anh_chup_chinh_sach jsonb NOT NULL,
    du_dieu_kien_le_khi_mo boolean NOT NULL DEFAULT false,
    trang_thai text NOT NULL DEFAULT 'open' CHECK (trang_thai IN ('open','closed')),
    so_phut_goi_hien_tai smallint NOT NULL CHECK (so_phut_goi_hien_tai IN (60,90)),
    mo_luc timestamptz NOT NULL,
    han_goi_mon timestamptz NOT NULL,
    nguoi_mo_id uuid NOT NULL ,
    dong_luc timestamptz,
    nguoi_dong_id uuid ,
    nguon_ghi_nhan text NOT NULL DEFAULT 'live' CHECK (nguon_ghi_nhan IN ('live','paper')),
    ma_doi_chieu_giay text,
    ghi_nhan_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT visits_policy_snapshot_ck CHECK (jsonb_typeof(anh_chup_chinh_sach)='object'),
    CONSTRAINT visits_deadline_ck CHECK (han_goi_mon>mo_luc),
    CONSTRAINT visits_close_ck CHECK ((trang_thai='open' AND dong_luc IS NULL AND nguoi_dong_id IS NULL) OR (trang_thai='closed' AND dong_luc IS NOT NULL AND nguoi_dong_id IS NOT NULL AND dong_luc>=mo_luc)),
    CONSTRAINT visits_offline_ck CHECK ((nguon_ghi_nhan='live' AND ma_doi_chieu_giay IS NULL) OR (nguon_ghi_nhan='paper' AND btrim(ma_doi_chieu_giay)<>''))
);
CREATE UNIQUE INDEX visits_one_open_per_table_uq ON buffet.luot_buffet(ban_an_id) WHERE trang_thai='open';
CREATE UNIQUE INDEX visits_offline_reference_uq ON buffet.luot_buffet(ma_doi_chieu_giay) WHERE ma_doi_chieu_giay IS NOT NULL;
CREATE INDEX visits_table_opened_idx ON buffet.luot_buffet(ban_an_id,mo_luc DESC);
CREATE INDEX visits_status_deadline_idx ON buffet.luot_buffet(trang_thai,han_goi_mon);
COMMENT ON TABLE buffet.luot_buffet IS 'Lượt buffet; trạng thái bill độc lập, hạn gọi không tự đóng lượt.';

-- 11. Ve an danh, moi dong la mot nguoi tham gia thuc te.
CREATE TABLE buffet.ve_khach (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    luot_buffet_id uuid NOT NULL REFERENCES buffet.luot_buffet(ma_id) ON DELETE RESTRICT,
    so_ve integer NOT NULL,
    nhom_tuoi text NOT NULL CHECK (nhom_tuoi IN ('adult','child')),
    goi_ban_dau_phut smallint NOT NULL CHECK (goi_ban_dau_phut IN (60,90)),
    tien_ve_ban_dau_vnd bigint NOT NULL CHECK (tien_ve_ban_dau_vnd>=0),
    tham_gia_luc timestamptz NOT NULL,
    roi_di_luc timestamptz,
    huy_hieu_luc timestamptz,
    nguoi_huy_hieu_id uuid ,
    ly_do_huy_hieu text,
    nguoi_ghi_nhan_id uuid ,
    ghi_nhan_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT tickets_no_ck CHECK (so_ve>0),
    CONSTRAINT tickets_departed_ck CHECK (roi_di_luc IS NULL OR roi_di_luc>=tham_gia_luc),
    CONSTRAINT tickets_invalidation_ck CHECK ((huy_hieu_luc IS NULL AND nguoi_huy_hieu_id IS NULL AND ly_do_huy_hieu IS NULL) OR (huy_hieu_luc IS NOT NULL AND nguoi_huy_hieu_id IS NOT NULL AND btrim(ly_do_huy_hieu)<>'' AND huy_hieu_luc>=tham_gia_luc))
);
CREATE UNIQUE INDEX tickets_visit_no_uq ON buffet.ve_khach(luot_buffet_id,so_ve);
CREATE INDEX tickets_visit_age_idx ON buffet.ve_khach(luot_buffet_id,nhom_tuoi,huy_hieu_luc);
CREATE INDEX tickets_joined_idx ON buffet.ve_khach(luot_buffet_id,tham_gia_luc);
ALTER TABLE buffet.ve_khach ADD CONSTRAINT tickets_id_visit_uq UNIQUE(ma_id,luot_buffet_id);
COMMENT ON TABLE buffet.ve_khach IS 'Một vé cho một người ẩn danh; rời sớm không xóa vé hoặc giảm số người đã dùng.';

-- 12. Lan nang goi/gia han, luu han truoc/sau va nguoi thao tac.
CREATE TABLE buffet.thay_doi_thoi_gian (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    luot_buffet_id uuid NOT NULL REFERENCES buffet.luot_buffet(ma_id) ON DELETE RESTRICT,
    loai_thay_doi text NOT NULL CHECK (loai_thay_doi IN ('upgrade','extension')),
    so_phut_them smallint NOT NULL,
    goi_truoc smallint NOT NULL CHECK (goi_truoc IN (60,90)),
    goi_sau smallint NOT NULL CHECK (goi_sau IN (60,90)),
    han_truoc timestamptz NOT NULL,
    han_sau timestamptz NOT NULL,
    xac_nhan_luc timestamptz NOT NULL,
    nhan_vien_id uuid NOT NULL ,
    ly_do text,
    ghi_nhan_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT time_changes_kind_ck CHECK ((loai_thay_doi='upgrade' AND so_phut_them=30 AND goi_truoc=60 AND goi_sau=90 AND han_sau=han_truoc) OR (loai_thay_doi='extension' AND so_phut_them IN (30,60) AND goi_sau=goi_truoc AND han_sau>han_truoc)),
    CONSTRAINT time_changes_reason_ck CHECK (ly_do IS NULL OR btrim(ly_do)<>'')
);
CREATE INDEX time_changes_visit_confirmed_idx ON buffet.thay_doi_thoi_gian(luot_buffet_id,xac_nhan_luc);
CREATE INDEX time_changes_staff_idx ON buffet.thay_doi_thoi_gian(nhan_vien_id,ghi_nhan_luc DESC);
ALTER TABLE buffet.thay_doi_thoi_gian ADD CONSTRAINT time_changes_id_visit_uq UNIQUE(ma_id,luot_buffet_id);
COMMENT ON TABLE buffet.thay_doi_thoi_gian IS 'Lịch sử nâng gói và gia hạn của cả bàn; điều kiện thời điểm hợp lệ do API khóa lượt kiểm tra.';

-- 13. Phi thu thoi gian gan voi mot ve va mot lan thay doi.
CREATE TABLE buffet.phi_thoi_gian_ve (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    luot_buffet_id uuid NOT NULL,
    thay_doi_thoi_gian_id uuid NOT NULL,
    ve_khach_id uuid NOT NULL,
    loai_phi text NOT NULL CHECK (loai_phi IN ('upgrade','extension')),
    so_tien_vnd bigint NOT NULL CHECK (so_tien_vnd>=0),
    tao_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ticket_time_charges_change_fk FOREIGN KEY (thay_doi_thoi_gian_id,luot_buffet_id) REFERENCES buffet.thay_doi_thoi_gian(ma_id,luot_buffet_id) ON DELETE RESTRICT,
    CONSTRAINT ticket_time_charges_ticket_fk FOREIGN KEY (ve_khach_id,luot_buffet_id) REFERENCES buffet.ve_khach(ma_id,luot_buffet_id) ON DELETE RESTRICT,
    CONSTRAINT ticket_time_charges_id_visit_uq UNIQUE (ma_id,luot_buffet_id)
);
CREATE UNIQUE INDEX ticket_time_charges_one_per_ticket_uq ON buffet.phi_thoi_gian_ve(thay_doi_thoi_gian_id,ve_khach_id);
CREATE INDEX ticket_time_charges_visit_idx ON buffet.phi_thoi_gian_ve(luot_buffet_id,ve_khach_id);
COMMENT ON TABLE buffet.phi_thoi_gian_ve IS 'Phân bổ phí nâng/gia hạn đúng các vé còn tham gia; giá trị hiệu lực có thể được điều chỉnh có lịch sử.';

-- 14. Sua phi cua mot ve; luu snapshot truoc/sau, khong ghi de giao dich goc.
CREATE TABLE buffet.hieu_chinh_phi_ve (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    phi_thoi_gian_ve_id uuid NOT NULL REFERENCES buffet.phi_thoi_gian_ve(ma_id) ON DELETE RESTRICT,
    lan_hieu_chinh integer NOT NULL,
    so_tien_truoc_vnd bigint NOT NULL CHECK (so_tien_truoc_vnd>=0),
    so_tien_sau_vnd bigint NOT NULL CHECK (so_tien_sau_vnd>=0),
    ly_do text NOT NULL,
    chi_tiet_truoc_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    chi_tiet_sau_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    nhan_vien_id uuid NOT NULL ,
    ghi_nhan_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ticket_charge_corrections_no_ck CHECK (lan_hieu_chinh>0),
    CONSTRAINT ticket_charge_corrections_reason_ck CHECK (btrim(ly_do)<>''),
    CONSTRAINT ticket_charge_corrections_json_ck CHECK (jsonb_typeof(chi_tiet_truoc_json)='object' AND jsonb_typeof(chi_tiet_sau_json)='object'),
    CONSTRAINT ticket_charge_corrections_changed_ck CHECK (so_tien_truoc_vnd<>so_tien_sau_vnd OR chi_tiet_truoc_json<>chi_tiet_sau_json)
);
CREATE UNIQUE INDEX ticket_charge_corrections_seq_uq ON buffet.hieu_chinh_phi_ve(phi_thoi_gian_ve_id,lan_hieu_chinh);
CREATE INDEX ticket_charge_corrections_staff_idx ON buffet.hieu_chinh_phi_ve(nhan_vien_id,ghi_nhan_luc DESC);
COMMENT ON TABLE buffet.hieu_chinh_phi_ve IS 'Sửa phí đã nhập nhầm với số trước/sau; API phải khóa charge và xác nhận chuỗi correction.';

-- 15. Sua so nguoi/moc thoi gian nhap nham, giu ca truoc/sau va ly do.
CREATE TABLE buffet.hieu_chinh_so_khach (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    luot_buffet_id uuid NOT NULL REFERENCES buffet.luot_buffet(ma_id) ON DELETE RESTRICT,
    ve_khach_id uuid,
    ten_truong_du_lieu text NOT NULL CHECK (ten_truong_du_lieu IN ('age_category','joined_at','departed_at','ticket_count')),
    gia_tri_truoc_json jsonb NOT NULL,
    gia_tri_sau_json jsonb NOT NULL,
    ly_do text NOT NULL,
    nhan_vien_id uuid NOT NULL ,
    ghi_nhan_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT guest_count_corrections_ticket_fk FOREIGN KEY(ve_khach_id,luot_buffet_id) REFERENCES buffet.ve_khach(ma_id,luot_buffet_id) ON DELETE RESTRICT,
    CONSTRAINT guest_count_corrections_json_ck CHECK (jsonb_typeof(gia_tri_truoc_json) IN ('object','array','string','number','boolean','null') AND jsonb_typeof(gia_tri_sau_json) IN ('object','array','string','number','boolean','null')),
    CONSTRAINT guest_count_corrections_reason_ck CHECK (btrim(ly_do)<>'')
);
CREATE INDEX guest_count_corrections_visit_idx ON buffet.hieu_chinh_so_khach(luot_buffet_id,ghi_nhan_luc DESC);
CREATE INDEX guest_count_corrections_ticket_idx ON buffet.hieu_chinh_so_khach(ve_khach_id) WHERE ve_khach_id IS NOT NULL;
COMMENT ON TABLE buffet.hieu_chinh_so_khach IS 'Audit sửa số người hoặc dữ liệu vé; ticket_id NULL dùng cho sửa tổng đếm.';

-- 16. Ma moi mot lan cap quyen cho mot trinh duyet.
CREATE TABLE buffet.loi_moi_thiet_bi (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    luot_buffet_id uuid NOT NULL REFERENCES buffet.luot_buffet(ma_id) ON DELETE RESTRICT,
    ma_bam_token bytea NOT NULL UNIQUE,
    nguoi_cap_id uuid NOT NULL ,
    cap_luc timestamptz NOT NULL DEFAULT now(),
    het_han_luc timestamptz NOT NULL,
    su_dung_luc timestamptz,
    thu_hoi_luc timestamptz,
    nguoi_thu_hoi_id uuid ,
    ly_do_thu_hoi text,
    CONSTRAINT device_invitations_hash_ck CHECK (octet_length(ma_bam_token)=32),
    CONSTRAINT device_invitations_window_ck CHECK (het_han_luc>cap_luc),
    CONSTRAINT device_invitations_used_ck CHECK (su_dung_luc IS NULL OR su_dung_luc>=cap_luc AND su_dung_luc<het_han_luc),
    CONSTRAINT device_invitations_revoked_ck CHECK ((thu_hoi_luc IS NULL AND nguoi_thu_hoi_id IS NULL AND ly_do_thu_hoi IS NULL) OR (thu_hoi_luc IS NOT NULL AND nguoi_thu_hoi_id IS NOT NULL AND ly_do_thu_hoi IS NOT NULL AND btrim(ly_do_thu_hoi)<>'' AND thu_hoi_luc>=cap_luc))
);
CREATE INDEX device_invitations_visit_idx ON buffet.loi_moi_thiet_bi(luot_buffet_id,cap_luc DESC);
CREATE INDEX device_invitations_unused_idx ON buffet.loi_moi_thiet_bi(het_han_luc) WHERE su_dung_luc IS NULL AND thu_hoi_luc IS NULL;
COMMENT ON TABLE buffet.loi_moi_thiet_bi IS 'Mã một lần lưu hash; consume lời mời và tạo phiên phải diễn ra nguyên tử trong API.';

-- 17. Phien trinh duyet duoc cap quyen, ton tai doc lap voi han goi mon.
CREATE TABLE buffet.phien_thiet_bi (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    luot_buffet_id uuid NOT NULL REFERENCES buffet.luot_buffet(ma_id) ON DELETE RESTRICT,
    loi_moi_thiet_bi_id uuid NOT NULL UNIQUE REFERENCES buffet.loi_moi_thiet_bi(ma_id) ON DELETE RESTRICT,
    ma_bam_token bytea NOT NULL UNIQUE,
    tham_gia_luc timestamptz NOT NULL DEFAULT now(),
    truy_cap_gan_nhat_luc timestamptz,
    thu_hoi_luc timestamptz,
    nguoi_thu_hoi_id uuid ,
    ly_do_thu_hoi text,
    CONSTRAINT device_sessions_hash_ck CHECK (octet_length(ma_bam_token)=32),
    CONSTRAINT device_sessions_last_seen_ck CHECK (truy_cap_gan_nhat_luc IS NULL OR truy_cap_gan_nhat_luc>=tham_gia_luc),
    CONSTRAINT device_sessions_revoked_ck CHECK ((thu_hoi_luc IS NULL AND nguoi_thu_hoi_id IS NULL AND ly_do_thu_hoi IS NULL) OR (thu_hoi_luc IS NOT NULL AND nguoi_thu_hoi_id IS NOT NULL AND ly_do_thu_hoi IS NOT NULL AND btrim(ly_do_thu_hoi)<>'' AND thu_hoi_luc>=tham_gia_luc)),
    CONSTRAINT device_sessions_id_visit_uq UNIQUE(ma_id,luot_buffet_id)
);
CREATE INDEX device_sessions_visit_live_idx ON buffet.phien_thiet_bi(luot_buffet_id,tham_gia_luc) WHERE thu_hoi_luc IS NULL;
CREATE INDEX device_sessions_revoked_by_idx ON buffet.phien_thiet_bi(nguoi_thu_hoi_id) WHERE nguoi_thu_hoi_id IS NOT NULL;
COMMENT ON TABLE buffet.phien_thiet_bi IS 'Phiên thiết bị gắn đúng lượt; hết hạn gọi chỉ khóa đặt món, không tự hủy quyền xem.';

-- 18. Don goi mon; moi lan gui la mot don doc lap.
CREATE TABLE buffet.don_goi_mon (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    luot_buffet_id uuid NOT NULL REFERENCES buffet.luot_buffet(ma_id) ON DELETE RESTRICT,
    phien_thiet_bi_tao_id uuid,
    nhan_vien_nhap_id uuid ,
    trang_thai text NOT NULL DEFAULT 'pending' CHECK (trang_thai IN ('pending','approved','completed','rejected','cancelled')),
    ghi_chu text,
    nhan_don_luc timestamptz NOT NULL,
    quyet_dinh_luc timestamptz,
    nguoi_quyet_dinh_id uuid ,
    hoan_tat_luc timestamptz,
    huy_luc timestamptz,
    phien_thiet_bi_huy_id uuid,
    nhan_vien_huy_id uuid ,
    ly_do_huy text,
    nguon_ghi_nhan text NOT NULL DEFAULT 'live' CHECK (nguon_ghi_nhan IN ('live','paper')),
    ma_doi_chieu_giay text,
    ghi_nhan_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT orders_creator_fk FOREIGN KEY(phien_thiet_bi_tao_id,luot_buffet_id) REFERENCES buffet.phien_thiet_bi(ma_id,luot_buffet_id) ON DELETE RESTRICT,
    CONSTRAINT orders_cancel_session_fk FOREIGN KEY(phien_thiet_bi_huy_id,luot_buffet_id) REFERENCES buffet.phien_thiet_bi(ma_id,luot_buffet_id) ON DELETE RESTRICT,
    CONSTRAINT orders_origin_ck CHECK ((nguon_ghi_nhan='live' AND phien_thiet_bi_tao_id IS NOT NULL AND nhan_vien_nhap_id IS NULL AND ma_doi_chieu_giay IS NULL) OR (nguon_ghi_nhan='paper' AND phien_thiet_bi_tao_id IS NULL AND nhan_vien_nhap_id IS NOT NULL AND btrim(ma_doi_chieu_giay)<>'')),
    CONSTRAINT orders_decision_ck CHECK ((trang_thai IN ('pending','cancelled') AND quyet_dinh_luc IS NULL AND nguoi_quyet_dinh_id IS NULL) OR (trang_thai IN ('approved','completed','rejected') AND quyet_dinh_luc IS NOT NULL AND nguoi_quyet_dinh_id IS NOT NULL)),
    CONSTRAINT orders_completion_ck CHECK ((trang_thai='completed' AND hoan_tat_luc IS NOT NULL) OR (trang_thai<>'completed' AND hoan_tat_luc IS NULL)),
    CONSTRAINT orders_cancel_ck CHECK ((trang_thai='cancelled' AND huy_luc IS NOT NULL AND ly_do_huy IS NOT NULL AND btrim(ly_do_huy)<>'') OR (trang_thai<>'cancelled' AND huy_luc IS NULL AND phien_thiet_bi_huy_id IS NULL AND nhan_vien_huy_id IS NULL AND ly_do_huy IS NULL)),
    CONSTRAINT orders_cancel_actor_ck CHECK (phien_thiet_bi_huy_id IS NULL OR nhan_vien_huy_id IS NULL),
    CONSTRAINT orders_offline_reference_uq UNIQUE(ma_doi_chieu_giay),
    CONSTRAINT orders_id_visit_uq UNIQUE(ma_id,luot_buffet_id)
);
CREATE INDEX orders_visit_received_idx ON buffet.don_goi_mon(luot_buffet_id,nhan_don_luc DESC);
CREATE INDEX orders_pending_idx ON buffet.don_goi_mon(luot_buffet_id,nhan_don_luc) WHERE trang_thai='pending';
CREATE INDEX orders_creator_idx ON buffet.don_goi_mon(phien_thiet_bi_tao_id,nhan_don_luc DESC) WHERE phien_thiet_bi_tao_id IS NOT NULL;
CREATE INDEX orders_decided_by_idx ON buffet.don_goi_mon(nguoi_quyet_dinh_id,quyet_dinh_luc DESC) WHERE nguoi_quyet_dinh_id IS NOT NULL;
COMMENT ON TABLE buffet.don_goi_mon IS 'Đơn theo từng lần gửi; đơn giấy giữ mã đối chiếu và người nhập, không giả lập phiên khách.';

-- 19. Dong mon va snapshot noi dung/quy cach tai luc nhan don.
CREATE TABLE buffet.chi_tiet_don_mon (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    don_goi_mon_id uuid NOT NULL REFERENCES buffet.don_goi_mon(ma_id) ON DELETE RESTRICT,
    luot_buffet_id uuid NOT NULL,
    mon_an_id uuid NOT NULL ,
    so_dong integer NOT NULL,
    ten_mon_chup_luc_dat text NOT NULL,
    don_vi_phan_chup_luc_dat text NOT NULL DEFAULT 'phần',
    quy_cach_phan_chup_luc_dat text NOT NULL,
    phien_ban_noi_dung_chup_luc_dat bigint,
    so_phan_khach_dat integer NOT NULL,
    so_phan_duyet integer NOT NULL DEFAULT 0,
    ghi_chu text,
    tao_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT order_items_order_visit_fk FOREIGN KEY(don_goi_mon_id,luot_buffet_id) REFERENCES buffet.don_goi_mon(ma_id,luot_buffet_id) ON DELETE RESTRICT,
    CONSTRAINT order_items_line_ck CHECK (so_dong>0 AND so_phan_khach_dat>0 AND so_phan_duyet BETWEEN 0 AND so_phan_khach_dat),
    CONSTRAINT order_items_snapshot_ck CHECK (btrim(ten_mon_chup_luc_dat)<>'' AND don_vi_phan_chup_luc_dat='phần' AND btrim(quy_cach_phan_chup_luc_dat)<>''),
    CONSTRAINT order_items_version_ck CHECK (phien_ban_noi_dung_chup_luc_dat IS NULL OR phien_ban_noi_dung_chup_luc_dat>0),
    CONSTRAINT order_items_id_visit_uq UNIQUE(ma_id,luot_buffet_id),
    CONSTRAINT order_items_order_line_uq UNIQUE(don_goi_mon_id,so_dong)
);
CREATE INDEX order_items_dish_idx ON buffet.chi_tiet_don_mon(mon_an_id);
CREATE INDEX order_items_visit_idx ON buffet.chi_tiet_don_mon(luot_buffet_id,don_goi_mon_id);
COMMENT ON TABLE buffet.chi_tiet_don_mon IS 'Dòng đơn theo số phần; snapshot v2 bảo toàn quy cách và tên dù menu thay đổi.';

-- 20. So phan bi loai truoc/sau duyet; khong tinh la da giao.
CREATE TABLE buffet.phan_mon_bi_loai (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    chi_tiet_don_mon_id uuid NOT NULL REFERENCES buffet.chi_tiet_don_mon(ma_id) ON DELETE RESTRICT,
    giai_doan_duyet text NOT NULL CHECK (giai_doan_duyet IN ('before_approval','after_approval')),
    so_luong integer NOT NULL CHECK (so_luong>0),
    ly_do text NOT NULL,
    nguoi_ghi_nhan_id uuid NOT NULL ,
    ghi_nhan_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT quantity_exclusions_reason_ck CHECK (btrim(ly_do)<>'')
);
CREATE INDEX quantity_exclusions_item_phase_idx ON buffet.phan_mon_bi_loai(chi_tiet_don_mon_id,giai_doan_duyet,ghi_nhan_luc);
CREATE INDEX quantity_exclusions_staff_idx ON buffet.phan_mon_bi_loai(nguoi_ghi_nhan_id,ghi_nhan_luc DESC);
COMMENT ON TABLE buffet.phan_mon_bi_loai IS 'Phần không thể phục vụ, chia theo trước/sau duyệt; tổng lượng cần đối chiếu trong transaction.';

-- 21. Mot dot giao mot dong mon.
CREATE TABLE buffet.lan_giao_mon (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    chi_tiet_don_mon_id uuid NOT NULL REFERENCES buffet.chi_tiet_don_mon(ma_id) ON DELETE RESTRICT,
    so_luong integer NOT NULL CHECK (so_luong>0),
    giao_luc timestamptz NOT NULL,
    nhan_vien_id uuid NOT NULL ,
    ghi_nhan_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT deliveries_id_item_uq UNIQUE(ma_id,chi_tiet_don_mon_id)
);
CREATE INDEX deliveries_item_served_idx ON buffet.lan_giao_mon(chi_tiet_don_mon_id,giao_luc);
CREATE INDEX deliveries_staff_idx ON buffet.lan_giao_mon(nhan_vien_id,ghi_nhan_luc DESC);
COMMENT ON TABLE buffet.lan_giao_mon IS 'Từng lần giao thực tế; không cho tổng giao vượt lượng duyệt sau khi tính sửa sai/loại.';

-- 22. Sua so luong giao nham, giu snapshot truoc/sau.
CREATE TABLE buffet.hieu_chinh_luong_giao (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    lan_giao_mon_id uuid NOT NULL REFERENCES buffet.lan_giao_mon(ma_id) ON DELETE RESTRICT,
    lan_hieu_chinh integer NOT NULL,
    so_phan_truoc integer NOT NULL CHECK (so_phan_truoc>=0),
    so_phan_sau integer NOT NULL CHECK (so_phan_sau>=0),
    ly_do text NOT NULL,
    nhan_vien_id uuid NOT NULL ,
    ghi_nhan_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT serving_corrections_no_ck CHECK (lan_hieu_chinh>0),
    CONSTRAINT serving_corrections_reason_ck CHECK (btrim(ly_do)<>''),
    CONSTRAINT serving_corrections_changed_ck CHECK (so_phan_truoc<>so_phan_sau)
);
CREATE UNIQUE INDEX serving_corrections_seq_uq ON buffet.hieu_chinh_luong_giao(lan_giao_mon_id,lan_hieu_chinh);
CREATE INDEX serving_corrections_staff_idx ON buffet.hieu_chinh_luong_giao(nhan_vien_id,ghi_nhan_luc DESC);
COMMENT ON TABLE buffet.hieu_chinh_luong_giao IS 'Audit sửa lượng giao; API phải khóa delivery và so lượng trước với giá trị hiệu lực.';

-- 23. Khach yeu cau nhan vien thanh toan; yeu cau khong tu chot bill.
CREATE TABLE buffet.yeu_cau_thanh_toan (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    luot_buffet_id uuid NOT NULL REFERENCES buffet.luot_buffet(ma_id) ON DELETE RESTRICT,
    phien_thiet_bi_yeu_cau_id uuid NOT NULL,
    yeu_cau_luc timestamptz NOT NULL DEFAULT now(),
    trang_thai text NOT NULL DEFAULT 'open' CHECK (trang_thai IN ('open','handled','cancelled')),
    xu_ly_luc timestamptz,
    nguoi_xu_ly_id uuid ,
    CONSTRAINT payment_requests_session_fk FOREIGN KEY(phien_thiet_bi_yeu_cau_id,luot_buffet_id) REFERENCES buffet.phien_thiet_bi(ma_id,luot_buffet_id) ON DELETE RESTRICT,
    CONSTRAINT payment_requests_handled_ck CHECK ((trang_thai='handled' AND xu_ly_luc IS NOT NULL AND nguoi_xu_ly_id IS NOT NULL) OR (trang_thai<>'handled' AND xu_ly_luc IS NULL AND nguoi_xu_ly_id IS NULL))
);
CREATE INDEX payment_requests_visit_idx ON buffet.yeu_cau_thanh_toan(luot_buffet_id,yeu_cau_luc DESC);
CREATE INDEX payment_requests_open_idx ON buffet.yeu_cau_thanh_toan(yeu_cau_luc) WHERE trang_thai='open';
COMMENT ON TABLE buffet.yeu_cau_thanh_toan IS 'Thông báo khách muốn thanh toán; nhân viên vẫn xử lý món và chốt bill riêng.';

-- 24. Mot bill chung cho mot visit; revision thay doi moi lan checkout.
CREATE TABLE buffet.may_in (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ma text NOT NULL UNIQUE,
    ten text NOT NULL,
    che_do_ket_noi text NOT NULL CHECK (che_do_ket_noi IN ('simulation','lan')),
    tham_chieu_diem_ket_noi text,
    model_may_in text,
    kho_giay_mm smallint,
    dang_hoat_dong boolean NOT NULL DEFAULT true,
    tao_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT printers_fields_ck CHECK (btrim(ma)<>'' AND btrim(ten)<>''),
    CONSTRAINT printers_connection_ck CHECK ((che_do_ket_noi='simulation') OR (che_do_ket_noi='lan' AND tham_chieu_diem_ket_noi IS NOT NULL AND btrim(tham_chieu_diem_ket_noi)<>'')),
    CONSTRAINT printers_paper_width_ck CHECK (kho_giay_mm IS NULL OR kho_giay_mm>0)
);
CREATE INDEX printers_active_idx ON buffet.may_in(dang_hoat_dong,ma);
COMMENT ON TABLE buffet.may_in IS 'Máy in vật lý hoặc giả lập; không tự điền model/IP chưa khảo sát.';

-- 32. Agent Windows; token rieng va co the thu hoi.
CREATE TABLE buffet.tac_nhan_in (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ten text NOT NULL,
    ma_bam_token bytea NOT NULL UNIQUE,
    dang_hoat_dong boolean NOT NULL DEFAULT true,
    thu_hoi_luc timestamptz,
    truy_cap_gan_nhat_luc timestamptz,
    tao_luc timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT print_agents_name_ck CHECK (btrim(ten)<>''),
    CONSTRAINT print_agents_token_ck CHECK (octet_length(ma_bam_token)=32),
    CONSTRAINT print_agents_revoked_ck CHECK (dang_hoat_dong=(thu_hoi_luc IS NULL)),
    CONSTRAINT print_agents_seen_ck CHECK (truy_cap_gan_nhat_luc IS NULL OR truy_cap_gan_nhat_luc>=tao_luc)
);
CREATE INDEX print_agents_active_seen_idx ON buffet.tac_nhan_in(dang_hoat_dong,truy_cap_gan_nhat_luc DESC);
COMMENT ON TABLE buffet.tac_nhan_in IS 'Chương trình in dùng credential riêng; không dùng tài khoản người dùng hoặc mật khẩu database.';

-- 33. Job in snapshot bat bien. Ho tro kitchen, tam tinh/thu bu, bill va in lai TD08.
CREATE TABLE buffet.cong_viec_in (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    don_goi_mon_id uuid REFERENCES buffet.don_goi_mon(ma_id) ON DELETE RESTRICT,
    hoa_don_id uuid ,
    phien_ban_hoa_don integer,
    may_in_id uuid NOT NULL REFERENCES buffet.may_in(ma_id) ON DELETE RESTRICT,
    loai_tai_lieu text NOT NULL CHECK (loai_tai_lieu IN ('kitchen_ticket','payment_provisional','payment_bill')),
    noi_dung_in_chup_luc_tao_json jsonb NOT NULL,
    nguoi_yeu_cau_id uuid NOT NULL ,
    tao_luc timestamptz NOT NULL DEFAULT now(),
    trang_thai text NOT NULL DEFAULT 'queued' CHECK (trang_thai IN ('queued','claimed','sending','printed','failed','unknown')),
    tac_nhan_nhan_viec_id uuid REFERENCES buffet.tac_nhan_in(ma_id) ON DELETE RESTRICT,
    het_han_nhan_viec_luc timestamptz,
    bat_dau_gui_luc timestamptz,
    ket_thuc_luc timestamptz,
    du_dieu_kien_thu_lai boolean NOT NULL DEFAULT false,
    la_in_lai boolean NOT NULL DEFAULT false,
    cong_viec_in_goc_id uuid REFERENCES buffet.cong_viec_in(ma_id) ON DELETE RESTRICT,
    ly_do_in_lai text,
    CONSTRAINT print_jobs_owner_ck CHECK ((loai_tai_lieu='kitchen_ticket' AND don_goi_mon_id IS NOT NULL AND hoa_don_id IS NULL AND phien_ban_hoa_don IS NULL) OR (loai_tai_lieu IN ('payment_provisional','payment_bill') AND don_goi_mon_id IS NULL AND hoa_don_id IS NOT NULL AND phien_ban_hoa_don IS NOT NULL AND phien_ban_hoa_don>0)),
    CONSTRAINT print_jobs_snapshot_ck CHECK (jsonb_typeof(noi_dung_in_chup_luc_tao_json)='object'),
    CONSTRAINT print_jobs_claim_ck CHECK ((trang_thai IN ('claimed','sending') AND tac_nhan_nhan_viec_id IS NOT NULL AND het_han_nhan_viec_luc IS NOT NULL) OR (trang_thai NOT IN ('claimed','sending') AND (tac_nhan_nhan_viec_id IS NULL OR trang_thai='printed' OR trang_thai='failed' OR trang_thai='unknown'))),
    CONSTRAINT print_jobs_sending_ck CHECK (bat_dau_gui_luc IS NULL OR bat_dau_gui_luc>=tao_luc),
    CONSTRAINT print_jobs_finished_ck CHECK (ket_thuc_luc IS NULL OR ket_thuc_luc>=tao_luc),
    CONSTRAINT print_jobs_retry_ck CHECK (NOT du_dieu_kien_thu_lai OR trang_thai='failed'),
    CONSTRAINT print_jobs_reprint_ck CHECK ((NOT la_in_lai AND cong_viec_in_goc_id IS NULL AND ly_do_in_lai IS NULL) OR (la_in_lai AND cong_viec_in_goc_id IS NOT NULL AND btrim(ly_do_in_lai)<>'')),
    CONSTRAINT print_jobs_not_self_ck CHECK (cong_viec_in_goc_id IS NULL OR cong_viec_in_goc_id<>ma_id)
);
CREATE INDEX print_jobs_queue_idx ON buffet.cong_viec_in(tao_luc) WHERE trang_thai='queued';
CREATE INDEX print_jobs_claim_idx ON buffet.cong_viec_in(tac_nhan_nhan_viec_id,het_han_nhan_viec_luc) WHERE trang_thai IN ('claimed','sending');
CREATE INDEX print_jobs_order_idx ON buffet.cong_viec_in(don_goi_mon_id,tao_luc) WHERE don_goi_mon_id IS NOT NULL;
CREATE INDEX print_jobs_invoice_idx ON buffet.cong_viec_in(hoa_don_id,phien_ban_hoa_don,tao_luc) WHERE hoa_don_id IS NOT NULL;
CREATE INDEX print_jobs_original_idx ON buffet.cong_viec_in(cong_viec_in_goc_id) WHERE cong_viec_in_goc_id IS NOT NULL;
COMMENT ON TABLE buffet.cong_viec_in IS 'Snapshot job in; phiếu tạm tính/QR thu bù khác bill đã thanh toán, không tự ghi nhận tiền.';

-- 34. Lan thu in; moi lan thu co attempt rieng de audit ket qua khong chac chan.
CREATE TABLE buffet.lan_thu_in (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    cong_viec_in_id uuid NOT NULL REFERENCES buffet.cong_viec_in(ma_id) ON DELETE RESTRICT,
    tac_nhan_in_id uuid NOT NULL REFERENCES buffet.tac_nhan_in(ma_id) ON DELETE RESTRICT,
    lan_thu integer NOT NULL,
    trang_thai text NOT NULL CHECK (trang_thai IN ('claimed','sending','printed','failed_safe','unknown')),
    bat_dau_luc timestamptz NOT NULL DEFAULT now(),
    xac_nhan_gui_luc timestamptz,
    ket_thuc_luc timestamptz,
    so_byte_da_gui bigint,
    chi_tiet_loi_json jsonb,
    CONSTRAINT print_attempts_no_ck CHECK (lan_thu>0),
    CONSTRAINT print_attempts_bytes_ck CHECK (so_byte_da_gui IS NULL OR so_byte_da_gui>=0),
    CONSTRAINT print_attempts_safe_ck CHECK (trang_thai<>'failed_safe' OR so_byte_da_gui=0),
    CONSTRAINT print_attempts_sending_ck CHECK (xac_nhan_gui_luc IS NULL OR xac_nhan_gui_luc>=bat_dau_luc),
    CONSTRAINT print_attempts_finished_ck CHECK (ket_thuc_luc IS NULL OR ket_thuc_luc>=bat_dau_luc),
    CONSTRAINT print_attempts_error_ck CHECK (chi_tiet_loi_json IS NULL OR jsonb_typeof(chi_tiet_loi_json)='object')
);
CREATE UNIQUE INDEX print_attempts_job_no_uq ON buffet.lan_thu_in(cong_viec_in_id,lan_thu);
CREATE UNIQUE INDEX print_attempts_one_active_uq ON buffet.lan_thu_in(cong_viec_in_id) WHERE trang_thai IN ('claimed','sending');
CREATE INDEX print_attempts_agent_idx ON buffet.lan_thu_in(tac_nhan_in_id,bat_dau_luc DESC);
COMMENT ON TABLE buffet.lan_thu_in IS 'Lịch sử từng lần gửi máy in; trạng thái unknown cần người kiểm tra, không tự retry.';

-- 35. Bien nhan idempotency cho retry sau mat phan hoi.
CREATE TABLE buffet.bien_nhan_chong_gui_lap (
    ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tai_khoan_id uuid ,
    phien_thiet_bi_id uuid REFERENCES buffet.phien_thiet_bi(ma_id) ON DELETE RESTRICT,
    tac_nhan_in_id uuid REFERENCES buffet.tac_nhan_in(ma_id) ON DELETE RESTRICT,
    thao_tac text NOT NULL,
    khoa_yeu_cau uuid NOT NULL,
    ma_bam_yeu_cau bytea NOT NULL,
    trang_thai text NOT NULL DEFAULT 'processing' CHECK (trang_thai IN ('processing','completed')),
    loai_doi_tuong_ket_qua text,
    doi_tuong_ket_qua_id uuid,
    ma_trang_thai_phan_hoi smallint,
    tom_tat_phan_hoi_json jsonb,
    tao_luc timestamptz NOT NULL DEFAULT now(),
    hoan_tat_luc timestamptz,
    giu_den_luc timestamptz NOT NULL,
    CONSTRAINT idempotency_one_owner_ck CHECK ((tai_khoan_id IS NOT NULL)::integer + (phien_thiet_bi_id IS NOT NULL)::integer + (tac_nhan_in_id IS NOT NULL)::integer=1),
    CONSTRAINT idempotency_operation_ck CHECK (btrim(thao_tac)<>''),
    CONSTRAINT idempotency_hash_ck CHECK (octet_length(ma_bam_yeu_cau)=32),
    CONSTRAINT idempotency_resource_ck CHECK ((trang_thai='processing' AND hoan_tat_luc IS NULL AND ma_trang_thai_phan_hoi IS NULL AND tom_tat_phan_hoi_json IS NULL) OR (trang_thai='completed' AND hoan_tat_luc IS NOT NULL AND ma_trang_thai_phan_hoi BETWEEN 100 AND 599 AND tom_tat_phan_hoi_json IS NOT NULL AND jsonb_typeof(tom_tat_phan_hoi_json)='object')),
    CONSTRAINT idempotency_retain_ck CHECK (giu_den_luc>tao_luc)
);
CREATE UNIQUE INDEX idempotency_account_key_uq ON buffet.bien_nhan_chong_gui_lap(tai_khoan_id,thao_tac,khoa_yeu_cau) WHERE tai_khoan_id IS NOT NULL;
CREATE UNIQUE INDEX idempotency_device_key_uq ON buffet.bien_nhan_chong_gui_lap(phien_thiet_bi_id,thao_tac,khoa_yeu_cau) WHERE phien_thiet_bi_id IS NOT NULL;
CREATE UNIQUE INDEX idempotency_agent_key_uq ON buffet.bien_nhan_chong_gui_lap(tac_nhan_in_id,thao_tac,khoa_yeu_cau) WHERE tac_nhan_in_id IS NOT NULL;
CREATE INDEX idempotency_retention_idx ON buffet.bien_nhan_chong_gui_lap(giu_den_luc);
CREATE INDEX idempotency_resource_idx ON buffet.bien_nhan_chong_gui_lap(loai_doi_tuong_ket_qua,doi_tuong_ket_qua_id) WHERE doi_tuong_ket_qua_id IS NOT NULL;
COMMENT ON TABLE buffet.bien_nhan_chong_gui_lap IS 'Biên nhận chống tạo trùng; FK đa hình resource do API xác thực và hoàn tất cùng transaction.';

-- FK ghép giu dong bill, payment va refund cung mot visit/invoice.

CREATE TABLE buffet.bien_nhan_api (pham_vi text PRIMARY KEY,ma_bam_yeu_cau bytea NOT NULL CHECK(octet_length(ma_bam_yeu_cau)=32),phan_hoi_json jsonb NOT NULL,tao_luc timestamptz NOT NULL DEFAULT now());
-- User confirmed 31/10/2026: upgrading 60 -> 90 adds exactly 30 minutes.
ALTER TABLE buffet.thay_doi_thoi_gian DROP CONSTRAINT time_changes_kind_ck;
ALTER TABLE buffet.thay_doi_thoi_gian ADD CONSTRAINT time_changes_kind_ck CHECK (
 (loai_thay_doi='upgrade' AND so_phut_them=30 AND goi_truoc=60 AND goi_sau=90 AND han_sau=han_truoc+interval '30 minutes')
 OR (loai_thay_doi='extension' AND so_phut_them IN (30,60) AND goi_sau=goi_truoc AND han_sau>han_truoc));

CREATE TABLE public.api_migrations(name text PRIMARY KEY,sha256 text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now());
INSERT INTO public.api_migrations(name,sha256) VALUES('001_source.sql','80fefbae9696e3f6653d84e40a23bcdc3eea77bb26cf8adbd6a3a1433256dfd7');
INSERT INTO public.api_migrations(name,sha256) VALUES('002_api_receipts.sql','9da28ea2e61e02ed5f1b1daabaab904fa97fdf19610f253a73a3a8e0e8ec2dcc');
INSERT INTO public.api_migrations(name,sha256) VALUES('003_upgrade_deadline.sql','2268f31bfb20fdc33810609633bd7f1ce34e4171f337887bd3f11d1f4c0a1c6b');
INSERT INTO public.api_migrations(name,sha256) VALUES('005_vietnamese_identifiers.sql','efd6a4295f961b385786e310a6ebd76eae6d293e788ef0da8757463b6e95d429');

-- 006_ui_workflows.sql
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
INSERT INTO public.api_migrations(name,sha256) VALUES('006_ui_workflows.sql','562aaf078b7fae010b59fe0fa1f660d3cd898d2303d5c3458bd90c2a5966b889');

-- 007_menu_outbox.sql
CREATE TABLE buffet.hang_doi_cap_nhat_mon (
 ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),mon_an_id uuid NOT NULL,con_mon boolean NOT NULL,
 nhan_vien_id uuid NOT NULL,tao_luc timestamptz NOT NULL DEFAULT clock_timestamp(),da_chuyen boolean NOT NULL DEFAULT false
);
CREATE INDEX cap_nhat_mon_chua_chuyen ON buffet.hang_doi_cap_nhat_mon(tao_luc) WHERE NOT da_chuyen;
INSERT INTO public.api_migrations(name,sha256) VALUES('007_menu_outbox.sql','406b586972390c06d723ca9f4fc00be5501852cc3ef8dff8abcc86322a78a4fe');

-- 008_guest_order_edits.sql
CREATE TABLE buffet.hieu_chinh_don_cho (
 ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 don_goi_mon_id uuid NOT NULL REFERENCES buffet.don_goi_mon(ma_id),
 phien_thiet_bi_id uuid NOT NULL REFERENCES buffet.phien_thiet_bi(ma_id),
 truoc_json jsonb NOT NULL, sau_json jsonb NOT NULL,
 ghi_nhan_luc timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX hieu_chinh_don_cho_don_idx ON buffet.hieu_chinh_don_cho(don_goi_mon_id,ghi_nhan_luc);
INSERT INTO public.api_migrations(name,sha256) VALUES('008_guest_order_edits.sql','d63cb1657ca183347ebd022eb317b84d77e31b2555e1b2951bf4a125241430b4');

-- 009_table_qr_sessions.sql
ALTER TABLE buffet.phien_thiet_bi
  ALTER COLUMN loi_moi_thiet_bi_id DROP NOT NULL;
INSERT INTO public.api_migrations(name,sha256) VALUES('009_table_qr_sessions.sql','d02372219e28fd81468144959f619c5d05884f185351654f07f24a5ea057dbdd');

-- 010_customer_information.sql
CREATE TABLE buffet.thong_tin_khach_hang (
  ma_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phien_thiet_bi_id uuid NOT NULL UNIQUE REFERENCES buffet.phien_thiet_bi(ma_id),
  ho_ten varchar(100) NOT NULL CHECK (char_length(btrim(ho_ten)) BETWEEN 1 AND 100),
  so_dien_thoai varchar(10) NOT NULL CHECK (so_dien_thoai ~ '^0[35789][0-9]{8}$'),
  tao_luc timestamptz NOT NULL DEFAULT clock_timestamp(),
  cap_nhat_luc timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX thong_tin_khach_hang_so_dien_thoai_idx
  ON buffet.thong_tin_khach_hang(so_dien_thoai);
COMMENT ON TABLE buffet.thong_tin_khach_hang IS
  'Thông tin khách tự khai cho từng phiên thiết bị trong lượt buffet, không phải tài khoản đăng nhập.';
INSERT INTO public.api_migrations(name,sha256) VALUES('010_customer_information.sql','313386448d1ea7c092aab13023d2cf62e72cf0377feee2fc655eef68e2dce456');

-- 011_ten_sdt_khach.sql
ALTER TABLE buffet.phien_thiet_bi
  ADD COLUMN ten_khach text,
  ADD COLUMN so_dien_thoai text,
  ADD COLUMN sua_thong_tin_luc timestamptz,
  ADD COLUMN nguoi_sua_thong_tin_id uuid,
  ADD CONSTRAINT phien_thiet_bi_ten_khach_ck
    CHECK (ten_khach IS NULL OR char_length(btrim(ten_khach)) BETWEEN 1 AND 50),
  ADD CONSTRAINT phien_thiet_bi_so_dien_thoai_ck
    CHECK (so_dien_thoai IS NULL OR so_dien_thoai ~ '^0[0-9]{9}$');

UPDATE buffet.phien_thiet_bi d
SET ten_khach = left(btrim(c.ho_ten), 50), so_dien_thoai = c.so_dien_thoai
FROM buffet.thong_tin_khach_hang c
WHERE c.phien_thiet_bi_id = d.ma_id;
INSERT INTO public.api_migrations(name,sha256) VALUES('011_ten_sdt_khach.sql','f927ef848b4a2e91f1f11f48e428d292e512261e46f70c237c0ad431705090ea');

-- 012_remove_duplicate_guest_information.sql
-- Preserve the current device profile, including staff corrections after 011.
UPDATE buffet.phien_thiet_bi AS d
SET ten_khach = COALESCE(d.ten_khach, left(btrim(c.ho_ten), 50)),
    so_dien_thoai = COALESCE(d.so_dien_thoai, c.so_dien_thoai)
FROM buffet.thong_tin_khach_hang AS c
WHERE c.phien_thiet_bi_id = d.ma_id
  AND (d.ten_khach IS NULL OR d.so_dien_thoai IS NULL);

DROP TABLE buffet.thong_tin_khach_hang;
INSERT INTO public.api_migrations(name,sha256) VALUES('012_remove_duplicate_guest_information.sql','138bee2e014d9336f6d35b01b3cf5021dc09261ca1ae2dab00496fe98d22bef5');
COMMIT;
