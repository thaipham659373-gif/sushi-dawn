-- DDL tách từ schema-v2.sql. Hướng dẫn và giới hạn liên kết xem README.md.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS buffet;
CREATE TABLE buffet.accounts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username text NOT NULL,
    display_name text NOT NULL,
    password_hash text NOT NULL,
    role text NOT NULL CHECK (role IN ('staff','manager')),
    active boolean NOT NULL DEFAULT true,
    disabled_at timestamptz,
    created_by uuid REFERENCES buffet.accounts(id) ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT accounts_username_ck CHECK (username = lower(btrim(username)) AND char_length(username) BETWEEN 3 AND 80),
    CONSTRAINT accounts_display_name_ck CHECK (btrim(display_name) <> ''),
    CONSTRAINT accounts_password_hash_ck CHECK (btrim(password_hash) <> ''),
    CONSTRAINT accounts_disabled_ck CHECK ((active AND disabled_at IS NULL) OR (NOT active AND disabled_at IS NOT NULL))
);
CREATE UNIQUE INDEX accounts_username_uq ON buffet.accounts(username);
CREATE INDEX accounts_role_active_idx ON buffet.accounts(role, active);
COMMENT ON TABLE buffet.accounts IS 'Tài khoản riêng của nhân viên và quản lý; quản lý không được suy ra quyền thu/phục vụ.';

-- 02. Phien dang nhap noi bo; chi luu hash token, co the thu hoi.
CREATE TABLE buffet.account_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid NOT NULL REFERENCES buffet.accounts(id) ON DELETE RESTRICT,
    token_hash bytea NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    last_seen_at timestamptz,
    revoked_at timestamptz,
    CONSTRAINT account_sessions_hash_ck CHECK (octet_length(token_hash)=32),
    CONSTRAINT account_sessions_expiry_ck CHECK (expires_at > created_at),
    CONSTRAINT account_sessions_last_seen_ck CHECK (last_seen_at IS NULL OR last_seen_at >= created_at),
    CONSTRAINT account_sessions_revoked_ck CHECK (revoked_at IS NULL OR revoked_at >= created_at)
);
CREATE INDEX account_sessions_account_expiry_idx ON buffet.account_sessions(account_id, expires_at DESC);
CREATE INDEX account_sessions_live_idx ON buffet.account_sessions(expires_at) WHERE revoked_at IS NULL;
COMMENT ON TABLE buffet.account_sessions IS 'Phiên đăng nhập nội bộ; lưu digest để không lộ token khi đọc database.';

-- 03. Ban an va ma QR cong khai; qr_key chi dinh ban, khong cap quyen goi mon.
CREATE TABLE buffet.policy_versions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    version_code text NOT NULL,
    name text NOT NULL,
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','retired')),
    child_under_age smallint NOT NULL DEFAULT 12,
    child_pay_percent smallint NOT NULL DEFAULT 70,
    effective_at timestamptz NOT NULL,
    published_at timestamptz,
    created_by uuid REFERENCES buffet.accounts(id) ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT policy_versions_code_ck CHECK (btrim(version_code)<>''),
    CONSTRAINT policy_versions_name_ck CHECK (btrim(name)<>''),
    CONSTRAINT policy_versions_age_ck CHECK (child_under_age BETWEEN 0 AND 17),
    CONSTRAINT policy_versions_percent_ck CHECK (child_pay_percent BETWEEN 0 AND 100),
    CONSTRAINT policy_versions_publish_ck CHECK ((status='draft' AND published_at IS NULL) OR (status<>'draft' AND published_at IS NOT NULL))
);
CREATE UNIQUE INDEX policy_versions_code_uq ON buffet.policy_versions(version_code);
CREATE INDEX policy_versions_effective_idx ON buffet.policy_versions(status, effective_at DESC);
COMMENT ON TABLE buffet.policy_versions IS 'Phiên bản cấu hình giá/ưu đãi; lượt dùng bản chụp chính sách tại lúc mở.';

-- 05. Muc gia theo loai goi/gia han, thoi luong va nhom tuoi.
CREATE TABLE buffet.policy_rates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    policy_version_id uuid NOT NULL REFERENCES buffet.policy_versions(id) ON DELETE RESTRICT,
    rate_kind text NOT NULL CHECK (rate_kind IN ('package','extension')),
    duration_minutes smallint NOT NULL,
    age_category text NOT NULL CHECK (age_category IN ('adult','child')),
    amount_vnd bigint NOT NULL CHECK (amount_vnd >= 0),
    CONSTRAINT policy_rates_duration_ck CHECK ((rate_kind='package' AND duration_minutes IN (60,90)) OR (rate_kind='extension' AND duration_minutes IN (30,60)))
);
CREATE UNIQUE INDEX policy_rates_version_tuple_uq ON buffet.policy_rates(policy_version_id,rate_kind,duration_minutes,age_category);
CREATE INDEX policy_rates_version_idx ON buffet.policy_rates(policy_version_id);
COMMENT ON TABLE buffet.policy_rates IS 'Bảng giá chuẩn hóa; tiền dùng bigint đồng Việt Nam, không dùng số thực.';

-- 06. Khoang uu dai theo phien ban; dung khoang nua mo [starts_at, ends_at).
CREATE TABLE buffet.policy_promotions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    policy_version_id uuid NOT NULL REFERENCES buffet.policy_versions(id) ON DELETE RESTRICT,
    name text NOT NULL,
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    minimum_participants integer NOT NULL DEFAULT 4,
    free_ticket_count integer NOT NULL DEFAULT 1,
    CONSTRAINT policy_promotions_name_ck CHECK (btrim(name)<>''),
    CONSTRAINT policy_promotions_range_ck CHECK (ends_at>starts_at),
    CONSTRAINT policy_promotions_counts_ck CHECK (minimum_participants>0 AND free_ticket_count>0 AND free_ticket_count<=minimum_participants),
    CONSTRAINT policy_promotions_current_rule_ck CHECK (minimum_participants=4 AND free_ticket_count=1)
);
CREATE INDEX policy_promotions_window_idx ON buffet.policy_promotions(policy_version_id,starts_at,ends_at);
COMMENT ON TABLE buffet.policy_promotions IS 'Khoảng ưu đãi; ngày lễ áp dụng khi mở lượt và đủ điều kiện người tham gia khi lập bill.';

-- 07. Nhom mon; ngung nhom khong xoa lich su.
CREATE TABLE buffet.menu_groups (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    sort_order integer NOT NULL DEFAULT 0,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT menu_groups_name_ck CHECK (btrim(name)<>''),
    CONSTRAINT menu_groups_sort_ck CHECK (sort_order>=0)
);
CREATE UNIQUE INDEX menu_groups_active_name_uq ON buffet.menu_groups(lower(name)) WHERE active;
CREATE INDEX menu_groups_listing_idx ON buffet.menu_groups(active,sort_order,name);
COMMENT ON TABLE buffet.menu_groups IS 'Nhóm thực đơn; active=false ẩn nhóm nhưng giữ liên kết của món và đơn cũ.';

-- 08. Mon sushi; anh tuy chon, portion_spec va version la bo sung v2.
CREATE TABLE buffet.menu_dishes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    menu_group_id uuid NOT NULL REFERENCES buffet.menu_groups(id) ON DELETE RESTRICT,
    name text NOT NULL,
    description text,
    image_storage_key text,
    portion_unit text NOT NULL DEFAULT 'phần',
    portion_spec text NOT NULL,
    content_version bigint NOT NULL DEFAULT 1,
    available boolean NOT NULL DEFAULT true,
    active boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0,
    updated_by uuid REFERENCES buffet.accounts(id) ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT menu_dishes_name_ck CHECK (btrim(name)<>''),
    CONSTRAINT menu_dishes_unit_ck CHECK (portion_unit='phần'),
    CONSTRAINT menu_dishes_portion_spec_ck CHECK (btrim(portion_spec)<>''),
    CONSTRAINT menu_dishes_version_ck CHECK (content_version>0),
    CONSTRAINT menu_dishes_sort_ck CHECK (sort_order>=0),
    CONSTRAINT menu_dishes_image_ck CHECK (image_storage_key IS NULL OR btrim(image_storage_key)<>'')
);
CREATE INDEX menu_dishes_group_listing_idx ON buffet.menu_dishes(menu_group_id,active,sort_order,name);
CREATE INDEX menu_dishes_available_idx ON buffet.menu_dishes(available) WHERE active;
CREATE INDEX menu_dishes_updated_by_idx ON buffet.menu_dishes(updated_by) WHERE updated_by IS NOT NULL;
COMMENT ON TABLE buffet.menu_dishes IS 'Món buffet; active là ngừng bán, available là còn/hết tạm; đơn giữ snapshot để bảo toàn lịch sử.';

-- 09. Tai khoan nhan chuyen khoan; thong tin nhay cam chi API noi bo duoc doc.
CREATE INDEX policy_promotions_version_window_idx ON buffet.policy_promotions(policy_version_id,starts_at,ends_at);
COMMIT;
