-- User confirmed 31/10/2026: upgrading 60 -> 90 adds exactly 30 minutes.
ALTER TABLE buffet.time_changes DROP CONSTRAINT time_changes_kind_ck;
ALTER TABLE buffet.time_changes ADD CONSTRAINT time_changes_kind_ck CHECK (
 (change_kind='upgrade' AND added_minutes=30 AND package_before=60 AND package_after=90 AND deadline_after=deadline_before+interval '30 minutes')
 OR (change_kind='extension' AND added_minutes IN (30,60) AND package_after=package_before AND deadline_after>deadline_before));
