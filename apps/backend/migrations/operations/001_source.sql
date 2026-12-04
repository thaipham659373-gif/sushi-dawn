-- DDL tách từ schema-v2.sql. Hướng dẫn và giới hạn liên kết xem README.md.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS buffet;
CREATE TABLE buffet.dining_tables (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL,
    label text NOT NULL,
    qr_key uuid NOT NULL DEFAULT gen_random_uuid(),
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT dining_tables_code_ck CHECK (btrim(code)<>''),
    CONSTRAINT dining_tables_label_ck CHECK (btrim(label)<>'')
);
CREATE UNIQUE INDEX dining_tables_code_uq ON buffet.dining_tables(code);
CREATE UNIQUE INDEX dining_tables_qr_key_uq ON buffet.dining_tables(qr_key);
CREATE INDEX dining_tables_active_idx ON buffet.dining_tables(active, code);
COMMENT ON TABLE buffet.dining_tables IS 'Danh mục bàn; QR cố định chỉ nhận diện bàn, quyền truy cập cần phiên thiết bị riêng.';

-- 04. Phien ban chinh sach gia; visit giu snapshot de thay doi moi khong doi luot cu.
CREATE TABLE buffet.visits (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    dining_table_id uuid NOT NULL REFERENCES buffet.dining_tables(id) ON DELETE RESTRICT,
    policy_version_id uuid NOT NULL ,
    policy_snapshot jsonb NOT NULL,
    holiday_eligible_at_open boolean NOT NULL DEFAULT false,
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
    current_package_minutes smallint NOT NULL CHECK (current_package_minutes IN (60,90)),
    opened_at timestamptz NOT NULL,
    order_deadline timestamptz NOT NULL,
    opened_by uuid NOT NULL ,
    closed_at timestamptz,
    closed_by uuid ,
    record_origin text NOT NULL DEFAULT 'live' CHECK (record_origin IN ('live','paper')),
    offline_reference text,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT visits_policy_snapshot_ck CHECK (jsonb_typeof(policy_snapshot)='object'),
    CONSTRAINT visits_deadline_ck CHECK (order_deadline>opened_at),
    CONSTRAINT visits_close_ck CHECK ((status='open' AND closed_at IS NULL AND closed_by IS NULL) OR (status='closed' AND closed_at IS NOT NULL AND closed_by IS NOT NULL AND closed_at>=opened_at)),
    CONSTRAINT visits_offline_ck CHECK ((record_origin='live' AND offline_reference IS NULL) OR (record_origin='paper' AND btrim(offline_reference)<>''))
);
CREATE UNIQUE INDEX visits_one_open_per_table_uq ON buffet.visits(dining_table_id) WHERE status='open';
CREATE UNIQUE INDEX visits_offline_reference_uq ON buffet.visits(offline_reference) WHERE offline_reference IS NOT NULL;
CREATE INDEX visits_table_opened_idx ON buffet.visits(dining_table_id,opened_at DESC);
CREATE INDEX visits_status_deadline_idx ON buffet.visits(status,order_deadline);
COMMENT ON TABLE buffet.visits IS 'Lượt buffet; trạng thái bill độc lập, hạn gọi không tự đóng lượt.';

-- 11. Ve an danh, moi dong la mot nguoi tham gia thuc te.
CREATE TABLE buffet.tickets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    visit_id uuid NOT NULL REFERENCES buffet.visits(id) ON DELETE RESTRICT,
    ticket_no integer NOT NULL,
    age_category text NOT NULL CHECK (age_category IN ('adult','child')),
    initial_package_minutes smallint NOT NULL CHECK (initial_package_minutes IN (60,90)),
    initial_amount_vnd bigint NOT NULL CHECK (initial_amount_vnd>=0),
    joined_at timestamptz NOT NULL,
    departed_at timestamptz,
    invalidated_at timestamptz,
    invalidated_by uuid ,
    invalidation_reason text,
    recorded_by uuid ,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT tickets_no_ck CHECK (ticket_no>0),
    CONSTRAINT tickets_departed_ck CHECK (departed_at IS NULL OR departed_at>=joined_at),
    CONSTRAINT tickets_invalidation_ck CHECK ((invalidated_at IS NULL AND invalidated_by IS NULL AND invalidation_reason IS NULL) OR (invalidated_at IS NOT NULL AND invalidated_by IS NOT NULL AND btrim(invalidation_reason)<>'' AND invalidated_at>=joined_at))
);
CREATE UNIQUE INDEX tickets_visit_no_uq ON buffet.tickets(visit_id,ticket_no);
CREATE INDEX tickets_visit_age_idx ON buffet.tickets(visit_id,age_category,invalidated_at);
CREATE INDEX tickets_joined_idx ON buffet.tickets(visit_id,joined_at);
ALTER TABLE buffet.tickets ADD CONSTRAINT tickets_id_visit_uq UNIQUE(id,visit_id);
COMMENT ON TABLE buffet.tickets IS 'Một vé cho một người ẩn danh; rời sớm không xóa vé hoặc giảm số người đã dùng.';

-- 12. Lan nang goi/gia han, luu han truoc/sau va nguoi thao tac.
CREATE TABLE buffet.time_changes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    visit_id uuid NOT NULL REFERENCES buffet.visits(id) ON DELETE RESTRICT,
    change_kind text NOT NULL CHECK (change_kind IN ('upgrade','extension')),
    added_minutes smallint NOT NULL,
    package_before smallint NOT NULL CHECK (package_before IN (60,90)),
    package_after smallint NOT NULL CHECK (package_after IN (60,90)),
    deadline_before timestamptz NOT NULL,
    deadline_after timestamptz NOT NULL,
    confirmed_at timestamptz NOT NULL,
    staff_id uuid NOT NULL ,
    reason text,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT time_changes_kind_ck CHECK ((change_kind='upgrade' AND added_minutes=30 AND package_before=60 AND package_after=90 AND deadline_after=deadline_before) OR (change_kind='extension' AND added_minutes IN (30,60) AND package_after=package_before AND deadline_after>deadline_before)),
    CONSTRAINT time_changes_reason_ck CHECK (reason IS NULL OR btrim(reason)<>'')
);
CREATE INDEX time_changes_visit_confirmed_idx ON buffet.time_changes(visit_id,confirmed_at);
CREATE INDEX time_changes_staff_idx ON buffet.time_changes(staff_id,recorded_at DESC);
ALTER TABLE buffet.time_changes ADD CONSTRAINT time_changes_id_visit_uq UNIQUE(id,visit_id);
COMMENT ON TABLE buffet.time_changes IS 'Lịch sử nâng gói và gia hạn của cả bàn; điều kiện thời điểm hợp lệ do API khóa lượt kiểm tra.';

-- 13. Phi thu thoi gian gan voi mot ve va mot lan thay doi.
CREATE TABLE buffet.ticket_time_charges (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    visit_id uuid NOT NULL,
    time_change_id uuid NOT NULL,
    ticket_id uuid NOT NULL,
    charge_kind text NOT NULL CHECK (charge_kind IN ('upgrade','extension')),
    amount_vnd bigint NOT NULL CHECK (amount_vnd>=0),
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ticket_time_charges_change_fk FOREIGN KEY (time_change_id,visit_id) REFERENCES buffet.time_changes(id,visit_id) ON DELETE RESTRICT,
    CONSTRAINT ticket_time_charges_ticket_fk FOREIGN KEY (ticket_id,visit_id) REFERENCES buffet.tickets(id,visit_id) ON DELETE RESTRICT,
    CONSTRAINT ticket_time_charges_id_visit_uq UNIQUE (id,visit_id)
);
CREATE UNIQUE INDEX ticket_time_charges_one_per_ticket_uq ON buffet.ticket_time_charges(time_change_id,ticket_id);
CREATE INDEX ticket_time_charges_visit_idx ON buffet.ticket_time_charges(visit_id,ticket_id);
COMMENT ON TABLE buffet.ticket_time_charges IS 'Phân bổ phí nâng/gia hạn đúng các vé còn tham gia; giá trị hiệu lực có thể được điều chỉnh có lịch sử.';

-- 14. Sua phi cua mot ve; luu snapshot truoc/sau, khong ghi de giao dich goc.
CREATE TABLE buffet.ticket_charge_corrections (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_time_charge_id uuid NOT NULL REFERENCES buffet.ticket_time_charges(id) ON DELETE RESTRICT,
    correction_no integer NOT NULL,
    amount_before_vnd bigint NOT NULL CHECK (amount_before_vnd>=0),
    amount_after_vnd bigint NOT NULL CHECK (amount_after_vnd>=0),
    reason text NOT NULL,
    detail_before jsonb NOT NULL DEFAULT '{}'::jsonb,
    detail_after jsonb NOT NULL DEFAULT '{}'::jsonb,
    staff_id uuid NOT NULL ,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ticket_charge_corrections_no_ck CHECK (correction_no>0),
    CONSTRAINT ticket_charge_corrections_reason_ck CHECK (btrim(reason)<>''),
    CONSTRAINT ticket_charge_corrections_json_ck CHECK (jsonb_typeof(detail_before)='object' AND jsonb_typeof(detail_after)='object'),
    CONSTRAINT ticket_charge_corrections_changed_ck CHECK (amount_before_vnd<>amount_after_vnd OR detail_before<>detail_after)
);
CREATE UNIQUE INDEX ticket_charge_corrections_seq_uq ON buffet.ticket_charge_corrections(ticket_time_charge_id,correction_no);
CREATE INDEX ticket_charge_corrections_staff_idx ON buffet.ticket_charge_corrections(staff_id,recorded_at DESC);
COMMENT ON TABLE buffet.ticket_charge_corrections IS 'Sửa phí đã nhập nhầm với số trước/sau; API phải khóa charge và xác nhận chuỗi correction.';

-- 15. Sua so nguoi/moc thoi gian nhap nham, giu ca truoc/sau va ly do.
CREATE TABLE buffet.guest_count_corrections (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    visit_id uuid NOT NULL REFERENCES buffet.visits(id) ON DELETE RESTRICT,
    ticket_id uuid,
    field_name text NOT NULL CHECK (field_name IN ('age_category','joined_at','departed_at','ticket_count')),
    value_before jsonb NOT NULL,
    value_after jsonb NOT NULL,
    reason text NOT NULL,
    staff_id uuid NOT NULL ,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT guest_count_corrections_ticket_fk FOREIGN KEY(ticket_id,visit_id) REFERENCES buffet.tickets(id,visit_id) ON DELETE RESTRICT,
    CONSTRAINT guest_count_corrections_json_ck CHECK (jsonb_typeof(value_before) IN ('object','array','string','number','boolean','null') AND jsonb_typeof(value_after) IN ('object','array','string','number','boolean','null')),
    CONSTRAINT guest_count_corrections_reason_ck CHECK (btrim(reason)<>'')
);
CREATE INDEX guest_count_corrections_visit_idx ON buffet.guest_count_corrections(visit_id,recorded_at DESC);
CREATE INDEX guest_count_corrections_ticket_idx ON buffet.guest_count_corrections(ticket_id) WHERE ticket_id IS NOT NULL;
COMMENT ON TABLE buffet.guest_count_corrections IS 'Audit sửa số người hoặc dữ liệu vé; ticket_id NULL dùng cho sửa tổng đếm.';

-- 16. Ma moi mot lan cap quyen cho mot trinh duyet.
CREATE TABLE buffet.device_invitations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    visit_id uuid NOT NULL REFERENCES buffet.visits(id) ON DELETE RESTRICT,
    token_hash bytea NOT NULL UNIQUE,
    issued_by uuid NOT NULL ,
    issued_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    used_at timestamptz,
    revoked_at timestamptz,
    revoked_by uuid ,
    revocation_reason text,
    CONSTRAINT device_invitations_hash_ck CHECK (octet_length(token_hash)=32),
    CONSTRAINT device_invitations_window_ck CHECK (expires_at>issued_at),
    CONSTRAINT device_invitations_used_ck CHECK (used_at IS NULL OR used_at>=issued_at AND used_at<expires_at),
    CONSTRAINT device_invitations_revoked_ck CHECK ((revoked_at IS NULL AND revoked_by IS NULL AND revocation_reason IS NULL) OR (revoked_at IS NOT NULL AND revoked_by IS NOT NULL AND revocation_reason IS NOT NULL AND btrim(revocation_reason)<>'' AND revoked_at>=issued_at))
);
CREATE INDEX device_invitations_visit_idx ON buffet.device_invitations(visit_id,issued_at DESC);
CREATE INDEX device_invitations_unused_idx ON buffet.device_invitations(expires_at) WHERE used_at IS NULL AND revoked_at IS NULL;
COMMENT ON TABLE buffet.device_invitations IS 'Mã một lần lưu hash; consume lời mời và tạo phiên phải diễn ra nguyên tử trong API.';

-- 17. Phien trinh duyet duoc cap quyen, ton tai doc lap voi han goi mon.
CREATE TABLE buffet.device_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    visit_id uuid NOT NULL REFERENCES buffet.visits(id) ON DELETE RESTRICT,
    invitation_id uuid NOT NULL UNIQUE REFERENCES buffet.device_invitations(id) ON DELETE RESTRICT,
    token_hash bytea NOT NULL UNIQUE,
    joined_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz,
    revoked_at timestamptz,
    revoked_by uuid ,
    revocation_reason text,
    CONSTRAINT device_sessions_hash_ck CHECK (octet_length(token_hash)=32),
    CONSTRAINT device_sessions_last_seen_ck CHECK (last_seen_at IS NULL OR last_seen_at>=joined_at),
    CONSTRAINT device_sessions_revoked_ck CHECK ((revoked_at IS NULL AND revoked_by IS NULL AND revocation_reason IS NULL) OR (revoked_at IS NOT NULL AND revoked_by IS NOT NULL AND revocation_reason IS NOT NULL AND btrim(revocation_reason)<>'' AND revoked_at>=joined_at)),
    CONSTRAINT device_sessions_id_visit_uq UNIQUE(id,visit_id)
);
CREATE INDEX device_sessions_visit_live_idx ON buffet.device_sessions(visit_id,joined_at) WHERE revoked_at IS NULL;
CREATE INDEX device_sessions_revoked_by_idx ON buffet.device_sessions(revoked_by) WHERE revoked_by IS NOT NULL;
COMMENT ON TABLE buffet.device_sessions IS 'Phiên thiết bị gắn đúng lượt; hết hạn gọi chỉ khóa đặt món, không tự hủy quyền xem.';

-- 18. Don goi mon; moi lan gui la mot don doc lap.
CREATE TABLE buffet.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    visit_id uuid NOT NULL REFERENCES buffet.visits(id) ON DELETE RESTRICT,
    creator_session_id uuid,
    staff_recorder_id uuid ,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','completed','rejected','cancelled')),
    note text,
    received_at timestamptz NOT NULL,
    decided_at timestamptz,
    decided_by uuid ,
    completed_at timestamptz,
    cancelled_at timestamptz,
    cancelled_by_session_id uuid,
    cancelled_by_staff_id uuid ,
    cancellation_reason text,
    record_origin text NOT NULL DEFAULT 'live' CHECK (record_origin IN ('live','paper')),
    offline_reference text,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT orders_creator_fk FOREIGN KEY(creator_session_id,visit_id) REFERENCES buffet.device_sessions(id,visit_id) ON DELETE RESTRICT,
    CONSTRAINT orders_cancel_session_fk FOREIGN KEY(cancelled_by_session_id,visit_id) REFERENCES buffet.device_sessions(id,visit_id) ON DELETE RESTRICT,
    CONSTRAINT orders_origin_ck CHECK ((record_origin='live' AND creator_session_id IS NOT NULL AND staff_recorder_id IS NULL AND offline_reference IS NULL) OR (record_origin='paper' AND creator_session_id IS NULL AND staff_recorder_id IS NOT NULL AND btrim(offline_reference)<>'')),
    CONSTRAINT orders_decision_ck CHECK ((status IN ('pending','cancelled') AND decided_at IS NULL AND decided_by IS NULL) OR (status IN ('approved','completed','rejected') AND decided_at IS NOT NULL AND decided_by IS NOT NULL)),
    CONSTRAINT orders_completion_ck CHECK ((status='completed' AND completed_at IS NOT NULL) OR (status<>'completed' AND completed_at IS NULL)),
    CONSTRAINT orders_cancel_ck CHECK ((status='cancelled' AND cancelled_at IS NOT NULL AND cancellation_reason IS NOT NULL AND btrim(cancellation_reason)<>'') OR (status<>'cancelled' AND cancelled_at IS NULL AND cancelled_by_session_id IS NULL AND cancelled_by_staff_id IS NULL AND cancellation_reason IS NULL)),
    CONSTRAINT orders_cancel_actor_ck CHECK (cancelled_by_session_id IS NULL OR cancelled_by_staff_id IS NULL),
    CONSTRAINT orders_offline_reference_uq UNIQUE(offline_reference),
    CONSTRAINT orders_id_visit_uq UNIQUE(id,visit_id)
);
CREATE INDEX orders_visit_received_idx ON buffet.orders(visit_id,received_at DESC);
CREATE INDEX orders_pending_idx ON buffet.orders(visit_id,received_at) WHERE status='pending';
CREATE INDEX orders_creator_idx ON buffet.orders(creator_session_id,received_at DESC) WHERE creator_session_id IS NOT NULL;
CREATE INDEX orders_decided_by_idx ON buffet.orders(decided_by,decided_at DESC) WHERE decided_by IS NOT NULL;
COMMENT ON TABLE buffet.orders IS 'Đơn theo từng lần gửi; đơn giấy giữ mã đối chiếu và người nhập, không giả lập phiên khách.';

-- 19. Dong mon va snapshot noi dung/quy cach tai luc nhan don.
CREATE TABLE buffet.order_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL REFERENCES buffet.orders(id) ON DELETE RESTRICT,
    visit_id uuid NOT NULL,
    dish_id uuid NOT NULL ,
    line_no integer NOT NULL,
    dish_name_snapshot text NOT NULL,
    portion_unit_snapshot text NOT NULL DEFAULT 'phần',
    portion_spec_snapshot text NOT NULL,
    dish_content_version_snapshot bigint,
    requested_quantity integer NOT NULL,
    approved_quantity integer NOT NULL DEFAULT 0,
    note text,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT order_items_order_visit_fk FOREIGN KEY(order_id,visit_id) REFERENCES buffet.orders(id,visit_id) ON DELETE RESTRICT,
    CONSTRAINT order_items_line_ck CHECK (line_no>0 AND requested_quantity>0 AND approved_quantity BETWEEN 0 AND requested_quantity),
    CONSTRAINT order_items_snapshot_ck CHECK (btrim(dish_name_snapshot)<>'' AND portion_unit_snapshot='phần' AND btrim(portion_spec_snapshot)<>''),
    CONSTRAINT order_items_version_ck CHECK (dish_content_version_snapshot IS NULL OR dish_content_version_snapshot>0),
    CONSTRAINT order_items_id_visit_uq UNIQUE(id,visit_id),
    CONSTRAINT order_items_order_line_uq UNIQUE(order_id,line_no)
);
CREATE INDEX order_items_dish_idx ON buffet.order_items(dish_id);
CREATE INDEX order_items_visit_idx ON buffet.order_items(visit_id,order_id);
COMMENT ON TABLE buffet.order_items IS 'Dòng đơn theo số phần; snapshot v2 bảo toàn quy cách và tên dù menu thay đổi.';

-- 20. So phan bi loai truoc/sau duyet; khong tinh la da giao.
CREATE TABLE buffet.quantity_exclusions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_item_id uuid NOT NULL REFERENCES buffet.order_items(id) ON DELETE RESTRICT,
    approval_phase text NOT NULL CHECK (approval_phase IN ('before_approval','after_approval')),
    quantity integer NOT NULL CHECK (quantity>0),
    reason text NOT NULL,
    recorded_by uuid NOT NULL ,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT quantity_exclusions_reason_ck CHECK (btrim(reason)<>'')
);
CREATE INDEX quantity_exclusions_item_phase_idx ON buffet.quantity_exclusions(order_item_id,approval_phase,recorded_at);
CREATE INDEX quantity_exclusions_staff_idx ON buffet.quantity_exclusions(recorded_by,recorded_at DESC);
COMMENT ON TABLE buffet.quantity_exclusions IS 'Phần không thể phục vụ, chia theo trước/sau duyệt; tổng lượng cần đối chiếu trong transaction.';

-- 21. Mot dot giao mot dong mon.
CREATE TABLE buffet.deliveries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_item_id uuid NOT NULL REFERENCES buffet.order_items(id) ON DELETE RESTRICT,
    quantity integer NOT NULL CHECK (quantity>0),
    served_at timestamptz NOT NULL,
    staff_id uuid NOT NULL ,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT deliveries_id_item_uq UNIQUE(id,order_item_id)
);
CREATE INDEX deliveries_item_served_idx ON buffet.deliveries(order_item_id,served_at);
CREATE INDEX deliveries_staff_idx ON buffet.deliveries(staff_id,recorded_at DESC);
COMMENT ON TABLE buffet.deliveries IS 'Từng lần giao thực tế; không cho tổng giao vượt lượng duyệt sau khi tính sửa sai/loại.';

-- 22. Sua so luong giao nham, giu snapshot truoc/sau.
CREATE TABLE buffet.serving_corrections (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    delivery_id uuid NOT NULL REFERENCES buffet.deliveries(id) ON DELETE RESTRICT,
    correction_no integer NOT NULL,
    quantity_before integer NOT NULL CHECK (quantity_before>=0),
    quantity_after integer NOT NULL CHECK (quantity_after>=0),
    reason text NOT NULL,
    staff_id uuid NOT NULL ,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT serving_corrections_no_ck CHECK (correction_no>0),
    CONSTRAINT serving_corrections_reason_ck CHECK (btrim(reason)<>''),
    CONSTRAINT serving_corrections_changed_ck CHECK (quantity_before<>quantity_after)
);
CREATE UNIQUE INDEX serving_corrections_seq_uq ON buffet.serving_corrections(delivery_id,correction_no);
CREATE INDEX serving_corrections_staff_idx ON buffet.serving_corrections(staff_id,recorded_at DESC);
COMMENT ON TABLE buffet.serving_corrections IS 'Audit sửa lượng giao; API phải khóa delivery và so lượng trước với giá trị hiệu lực.';

-- 23. Khach yeu cau nhan vien thanh toan; yeu cau khong tu chot bill.
CREATE TABLE buffet.payment_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    visit_id uuid NOT NULL REFERENCES buffet.visits(id) ON DELETE RESTRICT,
    requester_session_id uuid NOT NULL,
    requested_at timestamptz NOT NULL DEFAULT now(),
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','handled','cancelled')),
    handled_at timestamptz,
    handled_by uuid ,
    CONSTRAINT payment_requests_session_fk FOREIGN KEY(requester_session_id,visit_id) REFERENCES buffet.device_sessions(id,visit_id) ON DELETE RESTRICT,
    CONSTRAINT payment_requests_handled_ck CHECK ((status='handled' AND handled_at IS NOT NULL AND handled_by IS NOT NULL) OR (status<>'handled' AND handled_at IS NULL AND handled_by IS NULL))
);
CREATE INDEX payment_requests_visit_idx ON buffet.payment_requests(visit_id,requested_at DESC);
CREATE INDEX payment_requests_open_idx ON buffet.payment_requests(requested_at) WHERE status='open';
COMMENT ON TABLE buffet.payment_requests IS 'Thông báo khách muốn thanh toán; nhân viên vẫn xử lý món và chốt bill riêng.';

-- 24. Mot bill chung cho mot visit; revision thay doi moi lan checkout.
CREATE TABLE buffet.printers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE,
    name text NOT NULL,
    connection_mode text NOT NULL CHECK (connection_mode IN ('simulation','lan')),
    endpoint_reference text,
    model text,
    paper_width_mm smallint,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT printers_fields_ck CHECK (btrim(code)<>'' AND btrim(name)<>''),
    CONSTRAINT printers_connection_ck CHECK ((connection_mode='simulation') OR (connection_mode='lan' AND endpoint_reference IS NOT NULL AND btrim(endpoint_reference)<>'')),
    CONSTRAINT printers_paper_width_ck CHECK (paper_width_mm IS NULL OR paper_width_mm>0)
);
CREATE INDEX printers_active_idx ON buffet.printers(active,code);
COMMENT ON TABLE buffet.printers IS 'Máy in vật lý hoặc giả lập; không tự điền model/IP chưa khảo sát.';

-- 32. Agent Windows; token rieng va co the thu hoi.
CREATE TABLE buffet.print_agents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    token_hash bytea NOT NULL UNIQUE,
    active boolean NOT NULL DEFAULT true,
    revoked_at timestamptz,
    last_seen_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT print_agents_name_ck CHECK (btrim(name)<>''),
    CONSTRAINT print_agents_token_ck CHECK (octet_length(token_hash)=32),
    CONSTRAINT print_agents_revoked_ck CHECK (active=(revoked_at IS NULL)),
    CONSTRAINT print_agents_seen_ck CHECK (last_seen_at IS NULL OR last_seen_at>=created_at)
);
CREATE INDEX print_agents_active_seen_idx ON buffet.print_agents(active,last_seen_at DESC);
COMMENT ON TABLE buffet.print_agents IS 'Chương trình in dùng credential riêng; không dùng tài khoản người dùng hoặc mật khẩu database.';

-- 33. Job in snapshot bat bien. Ho tro kitchen, tam tinh/thu bu, bill va in lai TD08.
CREATE TABLE buffet.print_jobs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid REFERENCES buffet.orders(id) ON DELETE RESTRICT,
    invoice_id uuid ,
    invoice_revision integer,
    printer_id uuid NOT NULL REFERENCES buffet.printers(id) ON DELETE RESTRICT,
    document_type text NOT NULL CHECK (document_type IN ('kitchen_ticket','payment_provisional','payment_bill')),
    document_snapshot jsonb NOT NULL,
    requested_by uuid NOT NULL ,
    created_at timestamptz NOT NULL DEFAULT now(),
    status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','claimed','sending','printed','failed','unknown')),
    claimed_by_agent_id uuid REFERENCES buffet.print_agents(id) ON DELETE RESTRICT,
    lease_expires_at timestamptz,
    sending_at timestamptz,
    finished_at timestamptz,
    safe_to_retry boolean NOT NULL DEFAULT false,
    is_reprint boolean NOT NULL DEFAULT false,
    original_job_id uuid REFERENCES buffet.print_jobs(id) ON DELETE RESTRICT,
    reprint_reason text,
    CONSTRAINT print_jobs_owner_ck CHECK ((document_type='kitchen_ticket' AND order_id IS NOT NULL AND invoice_id IS NULL AND invoice_revision IS NULL) OR (document_type IN ('payment_provisional','payment_bill') AND order_id IS NULL AND invoice_id IS NOT NULL AND invoice_revision IS NOT NULL AND invoice_revision>0)),
    CONSTRAINT print_jobs_snapshot_ck CHECK (jsonb_typeof(document_snapshot)='object'),
    CONSTRAINT print_jobs_claim_ck CHECK ((status IN ('claimed','sending') AND claimed_by_agent_id IS NOT NULL AND lease_expires_at IS NOT NULL) OR (status NOT IN ('claimed','sending') AND (claimed_by_agent_id IS NULL OR status='printed' OR status='failed' OR status='unknown'))),
    CONSTRAINT print_jobs_sending_ck CHECK (sending_at IS NULL OR sending_at>=created_at),
    CONSTRAINT print_jobs_finished_ck CHECK (finished_at IS NULL OR finished_at>=created_at),
    CONSTRAINT print_jobs_retry_ck CHECK (NOT safe_to_retry OR status='failed'),
    CONSTRAINT print_jobs_reprint_ck CHECK ((NOT is_reprint AND original_job_id IS NULL AND reprint_reason IS NULL) OR (is_reprint AND original_job_id IS NOT NULL AND btrim(reprint_reason)<>'')),
    CONSTRAINT print_jobs_not_self_ck CHECK (original_job_id IS NULL OR original_job_id<>id)
);
CREATE INDEX print_jobs_queue_idx ON buffet.print_jobs(created_at) WHERE status='queued';
CREATE INDEX print_jobs_claim_idx ON buffet.print_jobs(claimed_by_agent_id,lease_expires_at) WHERE status IN ('claimed','sending');
CREATE INDEX print_jobs_order_idx ON buffet.print_jobs(order_id,created_at) WHERE order_id IS NOT NULL;
CREATE INDEX print_jobs_invoice_idx ON buffet.print_jobs(invoice_id,invoice_revision,created_at) WHERE invoice_id IS NOT NULL;
CREATE INDEX print_jobs_original_idx ON buffet.print_jobs(original_job_id) WHERE original_job_id IS NOT NULL;
COMMENT ON TABLE buffet.print_jobs IS 'Snapshot job in; phiếu tạm tính/QR thu bù khác bill đã thanh toán, không tự ghi nhận tiền.';

-- 34. Lan thu in; moi lan thu co attempt rieng de audit ket qua khong chac chan.
CREATE TABLE buffet.print_attempts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    print_job_id uuid NOT NULL REFERENCES buffet.print_jobs(id) ON DELETE RESTRICT,
    print_agent_id uuid NOT NULL REFERENCES buffet.print_agents(id) ON DELETE RESTRICT,
    attempt_no integer NOT NULL,
    status text NOT NULL CHECK (status IN ('claimed','sending','printed','failed_safe','unknown')),
    started_at timestamptz NOT NULL DEFAULT now(),
    sending_confirmed_at timestamptz,
    finished_at timestamptz,
    bytes_sent bigint,
    error_detail jsonb,
    CONSTRAINT print_attempts_no_ck CHECK (attempt_no>0),
    CONSTRAINT print_attempts_bytes_ck CHECK (bytes_sent IS NULL OR bytes_sent>=0),
    CONSTRAINT print_attempts_safe_ck CHECK (status<>'failed_safe' OR bytes_sent=0),
    CONSTRAINT print_attempts_sending_ck CHECK (sending_confirmed_at IS NULL OR sending_confirmed_at>=started_at),
    CONSTRAINT print_attempts_finished_ck CHECK (finished_at IS NULL OR finished_at>=started_at),
    CONSTRAINT print_attempts_error_ck CHECK (error_detail IS NULL OR jsonb_typeof(error_detail)='object')
);
CREATE UNIQUE INDEX print_attempts_job_no_uq ON buffet.print_attempts(print_job_id,attempt_no);
CREATE UNIQUE INDEX print_attempts_one_active_uq ON buffet.print_attempts(print_job_id) WHERE status IN ('claimed','sending');
CREATE INDEX print_attempts_agent_idx ON buffet.print_attempts(print_agent_id,started_at DESC);
COMMENT ON TABLE buffet.print_attempts IS 'Lịch sử từng lần gửi máy in; trạng thái unknown cần người kiểm tra, không tự retry.';

-- 35. Bien nhan idempotency cho retry sau mat phan hoi.
CREATE TABLE buffet.idempotency_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid ,
    device_session_id uuid REFERENCES buffet.device_sessions(id) ON DELETE RESTRICT,
    print_agent_id uuid REFERENCES buffet.print_agents(id) ON DELETE RESTRICT,
    operation text NOT NULL,
    request_key uuid NOT NULL,
    request_hash bytea NOT NULL,
    status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing','completed')),
    resource_type text,
    resource_id uuid,
    response_status smallint,
    response_summary jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz,
    retain_until timestamptz NOT NULL,
    CONSTRAINT idempotency_one_owner_ck CHECK ((account_id IS NOT NULL)::integer + (device_session_id IS NOT NULL)::integer + (print_agent_id IS NOT NULL)::integer=1),
    CONSTRAINT idempotency_operation_ck CHECK (btrim(operation)<>''),
    CONSTRAINT idempotency_hash_ck CHECK (octet_length(request_hash)=32),
    CONSTRAINT idempotency_resource_ck CHECK ((status='processing' AND completed_at IS NULL AND response_status IS NULL AND response_summary IS NULL) OR (status='completed' AND completed_at IS NOT NULL AND response_status BETWEEN 100 AND 599 AND response_summary IS NOT NULL AND jsonb_typeof(response_summary)='object')),
    CONSTRAINT idempotency_retain_ck CHECK (retain_until>created_at)
);
CREATE UNIQUE INDEX idempotency_account_key_uq ON buffet.idempotency_requests(account_id,operation,request_key) WHERE account_id IS NOT NULL;
CREATE UNIQUE INDEX idempotency_device_key_uq ON buffet.idempotency_requests(device_session_id,operation,request_key) WHERE device_session_id IS NOT NULL;
CREATE UNIQUE INDEX idempotency_agent_key_uq ON buffet.idempotency_requests(print_agent_id,operation,request_key) WHERE print_agent_id IS NOT NULL;
CREATE INDEX idempotency_retention_idx ON buffet.idempotency_requests(retain_until);
CREATE INDEX idempotency_resource_idx ON buffet.idempotency_requests(resource_type,resource_id) WHERE resource_id IS NOT NULL;
COMMENT ON TABLE buffet.idempotency_requests IS 'Biên nhận chống tạo trùng; FK đa hình resource do API xác thực và hoàn tất cùng transaction.';

-- FK ghép giu dong bill, payment va refund cung mot visit/invoice.
COMMIT;
