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
