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
