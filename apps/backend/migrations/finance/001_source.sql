-- DDL tách từ schema-v2.sql. Hướng dẫn và giới hạn liên kết xem README.md.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS buffet;
CREATE TABLE buffet.bank_accounts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bank_name text NOT NULL,
    account_number text NOT NULL,
    account_holder text NOT NULL,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT bank_accounts_fields_ck CHECK (btrim(bank_name)<>'' AND btrim(account_number)<>'' AND btrim(account_holder)<>'')
);
CREATE UNIQUE INDEX bank_accounts_number_uq ON buffet.bank_accounts(bank_name,account_number);
CREATE INDEX bank_accounts_active_idx ON buffet.bank_accounts(active);
COMMENT ON TABLE buffet.bank_accounts IS 'Tài khoản nhận của quán; không điền dữ liệu giả, giới hạn quyền đọc ở backend.';

-- 10. Luot buffet tai ban; mot ban toi da mot visit open.
CREATE TABLE buffet.invoices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    visit_id uuid NOT NULL UNIQUE ,
    invoice_code text NOT NULL UNIQUE,
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','checkout','paid')),
    checkout_revision integer NOT NULL DEFAULT 0,
    total_due_vnd bigint NOT NULL DEFAULT 0,
    pricing_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
    payment_method text CHECK (payment_method IN ('cash','bank_transfer')),
    checked_out_at timestamptz,
    checked_out_by uuid ,
    paid_in_full_at timestamptz,
    paid_in_full_by uuid ,
    bank_account_id uuid REFERENCES buffet.bank_accounts(id) ON DELETE RESTRICT,
    bank_account_snapshot jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT invoices_code_ck CHECK (btrim(invoice_code)<>''),
    CONSTRAINT invoices_revision_ck CHECK (checkout_revision>=0),
    CONSTRAINT invoices_total_ck CHECK (total_due_vnd>=0),
    CONSTRAINT invoices_snapshot_ck CHECK (jsonb_typeof(pricing_snapshot)='object' AND (bank_account_snapshot IS NULL OR jsonb_typeof(bank_account_snapshot)='object')),
    CONSTRAINT invoices_checkout_ck CHECK ((status='draft' AND checked_out_at IS NULL AND checked_out_by IS NULL AND paid_in_full_at IS NULL AND paid_in_full_by IS NULL) OR (status IN ('checkout','paid') AND checked_out_at IS NOT NULL AND checked_out_by IS NOT NULL AND checkout_revision>0)),
    CONSTRAINT invoices_paid_ck CHECK ((status='paid' AND paid_in_full_at IS NOT NULL AND paid_in_full_by IS NOT NULL) OR (status<>'paid' AND paid_in_full_at IS NULL AND paid_in_full_by IS NULL)),
    CONSTRAINT invoices_method_bank_ck CHECK ((payment_method='bank_transfer' AND bank_account_id IS NOT NULL AND bank_account_snapshot IS NOT NULL) OR (payment_method IS DISTINCT FROM 'bank_transfer' AND bank_account_id IS NULL AND bank_account_snapshot IS NULL)),
    CONSTRAINT invoices_id_visit_uq UNIQUE(id,visit_id),
    CONSTRAINT invoices_id_revision_uq UNIQUE(id,checkout_revision)
);
CREATE INDEX invoices_status_created_idx ON buffet.invoices(status,created_at DESC);
CREATE INDEX invoices_paid_at_idx ON buffet.invoices(paid_in_full_at) WHERE status='paid';
COMMENT ON TABLE buffet.invoices IS 'Bill duy nhất mỗi lượt; QR tạm tính là print job, không phải trạng thái đã thu.';

-- 25. Cac khoan tinh tien cua bill theo revision.
CREATE TABLE buffet.invoice_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id uuid NOT NULL REFERENCES buffet.invoices(id) ON DELETE RESTRICT,
    visit_id uuid NOT NULL ,
    checkout_revision integer NOT NULL,
    ticket_id uuid ,
    item_kind text NOT NULL CHECK (item_kind IN ('package','upgrade','extension','holiday_discount','adjustment')),
    description text NOT NULL,
    quantity integer NOT NULL DEFAULT 1,
    amount_vnd bigint NOT NULL,
    source_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT invoice_items_invoice_visit_fk FOREIGN KEY(invoice_id,visit_id) REFERENCES buffet.invoices(id,visit_id) ON DELETE RESTRICT,
    CONSTRAINT invoice_items_revision_ck CHECK (checkout_revision>0 AND quantity>0),
    CONSTRAINT invoice_items_description_ck CHECK (btrim(description)<>''),
    CONSTRAINT invoice_items_amount_ck CHECK ((item_kind='holiday_discount' AND amount_vnd<=0) OR (item_kind<>'holiday_discount' AND amount_vnd>=0))
);
CREATE INDEX invoice_items_revision_idx ON buffet.invoice_items(invoice_id,checkout_revision);
CREATE INDEX invoice_items_ticket_idx ON buffet.invoice_items(ticket_id) WHERE ticket_id IS NOT NULL;
CREATE INDEX invoice_items_kind_idx ON buffet.invoice_items(invoice_id,item_kind);
COMMENT ON TABLE buffet.invoice_items IS 'Các dòng giá vé/nâng/gia hạn/ưu đãi của một lần chốt; tổng bill phải đối chiếu trong transaction.';

-- 26. Su kien checkout/thu bill; audit chot lai va huy chot.
CREATE TABLE buffet.invoice_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id uuid NOT NULL REFERENCES buffet.invoices(id) ON DELETE RESTRICT,
    checkout_revision integer NOT NULL,
    event_type text NOT NULL CHECK (event_type IN ('checkout','checkout_cancelled','payment_recorded','paid_in_full','adjustment')),
    detail jsonb NOT NULL DEFAULT '{}'::jsonb,
    staff_id uuid NOT NULL ,
    occurred_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT invoice_events_revision_ck CHECK (checkout_revision>=0),
    CONSTRAINT invoice_events_detail_ck CHECK (jsonb_typeof(detail)='object')
);
CREATE INDEX invoice_events_invoice_idx ON buffet.invoice_events(invoice_id,occurred_at);
CREATE INDEX invoice_events_staff_idx ON buffet.invoice_events(staff_id,occurred_at DESC);
COMMENT ON TABLE buffet.invoice_events IS 'Lịch sử trạng thái bill; không xóa dấu đã chốt/đã thu khi hoàn tiền.';

-- 27. Khoan tien da xac minh nhan; tien nhan, tien thua va tien ap dung tach rieng.
CREATE TABLE buffet.payments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id uuid NOT NULL REFERENCES buffet.invoices(id) ON DELETE RESTRICT,
    checkout_revision integer NOT NULL,
    method text NOT NULL CHECK (method IN ('cash','bank_transfer')),
    received_amount_vnd bigint NOT NULL CHECK (received_amount_vnd>0),
    cash_change_vnd bigint NOT NULL DEFAULT 0 CHECK (cash_change_vnd>=0),
    applied_amount_vnd bigint NOT NULL CHECK (applied_amount_vnd>0),
    bank_account_id uuid REFERENCES buffet.bank_accounts(id) ON DELETE RESTRICT,
    bank_transaction_reference text,
    actual_received_at timestamptz NOT NULL,
    confirmed_at timestamptz NOT NULL DEFAULT now(),
    confirmed_by uuid NOT NULL ,
    record_origin text NOT NULL DEFAULT 'live' CHECK (record_origin IN ('live','paper')),
    offline_reference text,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT payments_cash_equation_ck CHECK ((method='cash' AND cash_change_vnd=received_amount_vnd-applied_amount_vnd AND bank_account_id IS NULL AND bank_transaction_reference IS NULL) OR (method='bank_transfer' AND cash_change_vnd=0 AND received_amount_vnd>=applied_amount_vnd AND bank_account_id IS NOT NULL AND btrim(bank_transaction_reference)<>'')),
    CONSTRAINT payments_revision_ck CHECK (checkout_revision>0),
    CONSTRAINT payments_origin_ck CHECK ((record_origin='live' AND offline_reference IS NULL) OR (record_origin='paper' AND btrim(offline_reference)<>'')),
    CONSTRAINT payments_offline_reference_uq UNIQUE(offline_reference),
    CONSTRAINT payments_id_invoice_uq UNIQUE(id,invoice_id)
);
CREATE UNIQUE INDEX payments_bank_reference_uq ON buffet.payments(bank_account_id,bank_transaction_reference) WHERE bank_account_id IS NOT NULL;
CREATE INDEX payments_invoice_idx ON buffet.payments(invoice_id,confirmed_at);
CREATE INDEX payments_confirmed_by_idx ON buffet.payments(confirmed_by,confirmed_at DESC);
COMMENT ON TABLE buffet.payments IS 'Khoản nhận đã xác minh; chuyển khoản do nhân viên đối chiếu, không suy ra từ ảnh.';

-- 28. Tien hoan that; loai hoan tach tien thua va giam doanh thu.
CREATE TABLE buffet.refunds (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id uuid NOT NULL REFERENCES buffet.payments(id) ON DELETE RESTRICT,
    invoice_id uuid NOT NULL REFERENCES buffet.invoices(id) ON DELETE RESTRICT,
    method text NOT NULL CHECK (method IN ('cash','bank_transfer')),
    refund_kind text NOT NULL CHECK (refund_kind IN ('excess_change','sale_reduction')),
    amount_vnd bigint NOT NULL CHECK (amount_vnd>0),
    reason text NOT NULL,
    bank_account_id uuid REFERENCES buffet.bank_accounts(id) ON DELETE RESTRICT,
    bank_transaction_reference text,
    actual_refunded_at timestamptz NOT NULL,
    refunded_by uuid NOT NULL ,
    record_origin text NOT NULL DEFAULT 'live' CHECK (record_origin IN ('live','paper')),
    offline_reference text UNIQUE,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT refunds_reason_ck CHECK (btrim(reason)<>''),
    CONSTRAINT refunds_bank_ck CHECK ((method='bank_transfer' AND bank_account_id IS NOT NULL AND btrim(bank_transaction_reference)<>'') OR (method='cash' AND bank_account_id IS NULL AND bank_transaction_reference IS NULL)),
    CONSTRAINT refunds_origin_ck CHECK ((record_origin='live' AND offline_reference IS NULL) OR (record_origin='paper' AND btrim(offline_reference)<>'')),
    CONSTRAINT refunds_id_invoice_uq UNIQUE(id,invoice_id)
);
CREATE UNIQUE INDEX refunds_bank_reference_uq ON buffet.refunds(bank_account_id,bank_transaction_reference) WHERE bank_account_id IS NOT NULL;
CREATE INDEX refunds_payment_idx ON buffet.refunds(payment_id,actual_refunded_at);
CREATE INDEX refunds_invoice_idx ON buffet.refunds(invoice_id,actual_refunded_at);
CREATE INDEX refunds_refunded_by_idx ON buffet.refunds(refunded_by,actual_refunded_at DESC);
COMMENT ON TABLE buffet.refunds IS 'Tiền thực hoàn, liên kết payment gốc; sale_reduction mới làm giảm doanh thu tại ngày hoàn.';

-- 29. Sua so lieu ghi nhan payment; khong phai giao dich nhan/hoan tien moi.
CREATE TABLE buffet.payment_corrections (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id uuid NOT NULL REFERENCES buffet.payments(id) ON DELETE RESTRICT,
    invoice_id uuid NOT NULL REFERENCES buffet.invoices(id) ON DELETE RESTRICT,
    method text NOT NULL CHECK (method IN ('cash','bank_transfer')),
    correction_no integer NOT NULL,
    received_before_vnd bigint NOT NULL CHECK (received_before_vnd>=0),
    received_after_vnd bigint NOT NULL CHECK (received_after_vnd>=0),
    change_before_vnd bigint NOT NULL CHECK (change_before_vnd>=0),
    change_after_vnd bigint NOT NULL CHECK (change_after_vnd>=0),
    applied_before_vnd bigint NOT NULL CHECK (applied_before_vnd>=0),
    applied_after_vnd bigint NOT NULL CHECK (applied_after_vnd>=0),
    detail_before jsonb NOT NULL DEFAULT '{}'::jsonb,
    detail_after jsonb NOT NULL DEFAULT '{}'::jsonb,
    reason text NOT NULL,
    staff_id uuid NOT NULL ,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT payment_corrections_seq_ck CHECK (correction_no>0),
    CONSTRAINT payment_corrections_reason_ck CHECK (btrim(reason)<>''),
    CONSTRAINT payment_corrections_json_ck CHECK (jsonb_typeof(detail_before)='object' AND jsonb_typeof(detail_after)='object'),
    CONSTRAINT payment_corrections_equation_ck CHECK ((method='cash' AND received_after_vnd=applied_after_vnd+change_after_vnd) OR (method='bank_transfer' AND change_after_vnd=0 AND received_after_vnd>=applied_after_vnd)),
    CONSTRAINT payment_corrections_changed_ck CHECK (ROW(received_before_vnd,change_before_vnd,applied_before_vnd,detail_before) IS DISTINCT FROM ROW(received_after_vnd,change_after_vnd,applied_after_vnd,detail_after))
);
CREATE UNIQUE INDEX payment_corrections_seq_uq ON buffet.payment_corrections(payment_id,correction_no);
CREATE INDEX payment_corrections_invoice_idx ON buffet.payment_corrections(invoice_id,recorded_at DESC);
CREATE INDEX payment_corrections_staff_idx ON buffet.payment_corrections(staff_id,recorded_at DESC);
COMMENT ON TABLE buffet.payment_corrections IS 'Snapshot trước/sau của lỗi nhập payment; tiền thực chuyển phải có refunds/payments riêng.';

-- 30. Metadata chung cho anh rieng cua payment hoac refund.
CREATE TABLE buffet.attachments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id uuid REFERENCES buffet.payments(id) ON DELETE RESTRICT,
    refund_id uuid REFERENCES buffet.refunds(id) ON DELETE RESTRICT,
    private_storage_key text NOT NULL UNIQUE,
    media_type text NOT NULL CHECK (media_type IN ('image/jpeg','image/png','image/webp')),
    byte_size bigint NOT NULL CHECK (byte_size>0),
    sha256 bytea NOT NULL,
    uploaded_by uuid NOT NULL ,
    uploaded_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT attachments_one_owner_ck CHECK ((payment_id IS NOT NULL)::integer + (refund_id IS NOT NULL)::integer = 1),
    CONSTRAINT attachments_storage_key_ck CHECK (btrim(private_storage_key)<>''),
    CONSTRAINT attachments_sha_ck CHECK (octet_length(sha256)=32)
);
CREATE INDEX attachments_payment_idx ON buffet.attachments(payment_id) WHERE payment_id IS NOT NULL;
CREATE INDEX attachments_refund_idx ON buffet.attachments(refund_id) WHERE refund_id IS NOT NULL;
CREATE INDEX attachments_uploaded_by_idx ON buffet.attachments(uploaded_by,uploaded_at DESC);
COMMENT ON TABLE buffet.attachments IS 'Metadata ảnh chứng từ; tệp nằm ở storage riêng, khách không được nhận đường dẫn.';

-- 31. Cau hinh may in (LAN hoac mo phong).
ALTER TABLE buffet.payments
    ADD CONSTRAINT payments_invoice_revision_fk FOREIGN KEY(invoice_id,checkout_revision) REFERENCES buffet.invoices(id,checkout_revision) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE buffet.refunds
    ADD CONSTRAINT refunds_payment_invoice_fk FOREIGN KEY(payment_id,invoice_id) REFERENCES buffet.payments(id,invoice_id) ON DELETE RESTRICT;
ALTER TABLE buffet.payment_corrections
    ADD CONSTRAINT payment_corrections_payment_invoice_fk FOREIGN KEY(payment_id,invoice_id) REFERENCES buffet.payments(id,invoice_id) ON DELETE RESTRICT;
CREATE INDEX invoices_bank_account_idx ON buffet.invoices(bank_account_id) WHERE bank_account_id IS NOT NULL;
-- Doanh thu theo ngày: khoản đã áp dụng trừ hoàn tiền làm giảm doanh thu.
CREATE VIEW buffet.revenue_daily AS
WITH movements AS (
    SELECT actual_received_at::date AS revenue_date, applied_amount_vnd AS amount_vnd FROM buffet.payments
    UNION ALL
    SELECT actual_refunded_at::date AS revenue_date, -amount_vnd AS amount_vnd FROM buffet.refunds WHERE refund_kind = 'sale_reduction'
)
SELECT revenue_date, SUM(amount_vnd)::bigint AS net_revenue_vnd FROM movements GROUP BY revenue_date;
COMMIT;
