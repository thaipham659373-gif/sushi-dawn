ALTER TABLE buffet.hoa_don
  DROP CONSTRAINT invoices_method_bank_ck,
  ADD CONSTRAINT invoices_bank_snapshot_ck CHECK (
    (tai_khoan_nhan_tien_id IS NULL) = (anh_chup_tai_khoan_nhan_json IS NULL)
  );
