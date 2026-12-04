-- Preserve the current device profile, including staff corrections after 011.
UPDATE buffet.phien_thiet_bi AS d
SET ten_khach = COALESCE(d.ten_khach, left(btrim(c.ho_ten), 50)),
    so_dien_thoai = COALESCE(d.so_dien_thoai, c.so_dien_thoai)
FROM buffet.thong_tin_khach_hang AS c
WHERE c.phien_thiet_bi_id = d.ma_id
  AND (d.ten_khach IS NULL OR d.so_dien_thoai IS NULL);

DROP TABLE buffet.thong_tin_khach_hang;
