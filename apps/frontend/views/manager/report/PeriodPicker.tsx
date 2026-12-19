'use client';

import { businessDate } from '@/models/manager/bill-data';
import ui from '@/views/shared/ui.module.css';
import {
  type GroupBy,
  PRESETS,
  type Period,
  type Preset,
  periodText,
  presetRange,
  validPeriod,
} from '@/models/manager/period';
import styles from '@/views/manager/report/report.module.css';

// Bộ chọn kỳ báo cáo: kỳ có sẵn (hôm nay, hôm qua, 7 ngày, tháng này, năm nay) hoặc khoảng ngày tùy chọn;
// tùy màn có thêm "Xem theo ngày / tháng / năm" cho biểu đồ.

const GROUPS: { key: GroupBy; label: string }[] = [
  { key: 'day', label: 'Theo ngày' },
  { key: 'month', label: 'Theo tháng' },
  { key: 'year', label: 'Theo năm' },
];

export function PeriodPicker({
  value,
  onChange,
  withGroup = false,
}: {
  value: Period;
  onChange: (p: Period) => void;
  withGroup?: boolean;
}) {
  const pick = (preset: Preset) =>
    onChange({ ...value, preset, ...presetRange(preset, value.from, value.to) });
  return (
    <div className={styles.picker}>
      <div className={styles.pickerRow}>
        <div className={`${ui.tabs} ${styles.presets}`} role="group" aria-label="Kỳ báo cáo">
          {PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              className={value.preset === p.key ? ui.tabOn : ui.tab}
              aria-pressed={value.preset === p.key}
              onClick={() => pick(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>
        {withGroup ? (
          <select
            className={styles.group}
            value={value.groupBy}
            onChange={(e) => onChange({ ...value, groupBy: e.target.value as GroupBy })}
            aria-label="Xem theo"
          >
            {GROUPS.map((g) => (
              <option key={g.key} value={g.key}>
                {g.label}
              </option>
            ))}
          </select>
        ) : null}
      </div>
      {value.preset === 'custom' ? (
        <div className={styles.dates}>
          <label>
            Từ ngày
            <input
              type="date"
              value={value.from}
              max={value.to || businessDate()}
              onChange={(e) => onChange({ ...value, from: e.target.value })}
            />
          </label>
          <label>
            Đến ngày
            <input
              type="date"
              value={value.to}
              min={value.from}
              max={businessDate()}
              onChange={(e) => onChange({ ...value, to: e.target.value })}
            />
          </label>
        </div>
      ) : null}
      <p className={styles.periodText}>
        {validPeriod(value) ? periodText(value) : 'Chọn khoảng ngày hợp lệ'} · ngày kinh doanh 09:00 → 09:00
        hôm sau, giờ Việt Nam
      </p>
    </div>
  );
}
