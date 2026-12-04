-- Separate availability ordering from menu content edits.
ALTER TABLE buffet.mon_an ADD COLUMN cap_nhat_con_mon_luc timestamptz NOT NULL DEFAULT clock_timestamp();
