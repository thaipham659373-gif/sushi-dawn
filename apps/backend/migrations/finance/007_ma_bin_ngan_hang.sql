ALTER TABLE buffet.tai_khoan_nhan_tien
  ADD COLUMN ma_bin_ngan_hang text CHECK (ma_bin_ngan_hang ~ '^[0-9]{6}$');

UPDATE buffet.tai_khoan_nhan_tien
SET ma_bin_ngan_hang = '970436'
WHERE lower(btrim(ten_ngan_hang)) IN ('vietcombank', 'vcb', '970436');

UPDATE buffet.hoa_don
SET anh_chup_tai_khoan_nhan_json = anh_chup_tai_khoan_nhan_json || '{"bankBin":"970436"}'::jsonb
WHERE lower(btrim(anh_chup_tai_khoan_nhan_json->>'bankName')) IN ('vietcombank', 'vcb', '970436')
  AND NOT (anh_chup_tai_khoan_nhan_json ? 'bankBin');
