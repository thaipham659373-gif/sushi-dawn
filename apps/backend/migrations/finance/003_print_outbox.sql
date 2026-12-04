CREATE TABLE buffet.print_outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 invoice_id uuid NOT NULL REFERENCES buffet.invoices(id),
 invoice_revision integer NOT NULL CHECK(invoice_revision>0),
 printer_id uuid NOT NULL,
 document_type text NOT NULL CHECK(document_type IN ('payment_provisional','payment_bill')),
 document_snapshot jsonb NOT NULL CHECK(jsonb_typeof(document_snapshot)='object'),
 requested_by uuid NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','delivered')),
 created_at timestamptz NOT NULL DEFAULT now(),delivered_at timestamptz
);
CREATE INDEX print_outbox_pending_idx ON buffet.print_outbox(created_at) WHERE status='pending';
