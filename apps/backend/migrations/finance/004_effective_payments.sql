-- Preserve the original payment; latest correction changes recorded received/change only.
CREATE VIEW buffet.effective_payments AS
SELECT p.id,p.invoice_id,p.checkout_revision,p.method,
 COALESCE(c.received_after_vnd,p.received_amount_vnd) AS received_amount_vnd,
 COALESCE(c.change_after_vnd,p.cash_change_vnd) AS cash_change_vnd,
 COALESCE(c.applied_after_vnd,p.applied_amount_vnd) AS applied_amount_vnd,
 p.bank_account_id,p.bank_transaction_reference,p.actual_received_at,p.confirmed_at,p.confirmed_by,p.record_origin,p.offline_reference,p.recorded_at
FROM buffet.payments p LEFT JOIN LATERAL (
 SELECT * FROM buffet.payment_corrections c WHERE c.payment_id=p.id ORDER BY correction_no DESC LIMIT 1
) c ON true;
