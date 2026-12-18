import { businessDate, dayLabel } from '@/models/manager/bill-data';

// Kỳ báo cáo dùng chung cho các màn báo cáo. Ngày kinh doanh: 09:00 → trước 09:00 hôm sau, giờ Việt Nam.

export type GroupBy = 'day' | 'month' | 'year';
export type Preset = 'today' | 'yesterday' | '7' | 'month' | 'year' | 'custom';
export type Period = { preset: Preset; from: string; to: string; groupBy: GroupBy };

export const PRESETS: { key: Preset; label: string }[] = [
  { key: 'today', label: 'Hôm nay' },
  { key: 'yesterday', label: 'Hôm qua' },
  { key: '7', label: '7 ngày' },
  { key: 'month', label: 'Tháng này' },
  { key: 'year', label: 'Năm nay' },
  { key: 'custom', label: 'Tùy chọn' },
];

/** Khoảng ngày của một kỳ có sẵn (kỳ "Tùy chọn" giữ from/to đang có). */
export function presetRange(preset: Preset, from: string, to: string) {
  const today = businessDate();
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'yesterday') return { from: businessDate(-1), to: businessDate(-1) };
  if (preset === '7') return { from: businessDate(-6), to: today };
  if (preset === 'month') return { from: today.slice(0, 8) + '01', to: today };
  if (preset === 'year') return { from: today.slice(0, 5) + '01-01', to: today };
  return { from, to };
}

export const periodText = (p: Period) =>
  p.from === p.to ? `Ngày kinh doanh ${dayLabel(p.from)}` : `${dayLabel(p.from)} → ${dayLabel(p.to)}`;

export const validPeriod = (p: Period) => !!p.from && !!p.to && p.from <= p.to;

/** Query chung của QL01–QL06. */
export const periodQuery = (p: Period, extra: Record<string, string> = {}) =>
  new URLSearchParams({ fromBusinessDate: p.from, toBusinessDate: p.to, ...extra }).toString();

/** Nhãn một mốc trong chuỗi số liệu: 2026-11-25 → 25/11, 2026-11 → 11/2026, 2026 → 2026. */
export const pointLabel = (key: string) =>
  key.length === 10
    ? key.slice(8, 10) + '/' + key.slice(5, 7)
    : key.length === 7
      ? key.slice(5) + '/' + key.slice(0, 4)
      : key;

/** Liệt kê đủ các mốc trong kỳ (ngày/tháng/năm) để biểu đồ không bỏ sót mốc không có số liệu. */
export function periodKeys(p: Period): string[] {
  const keys: string[] = [];
  if (p.groupBy === 'year') {
    for (let y = Number(p.from.slice(0, 4)); y <= Number(p.to.slice(0, 4)); y += 1) keys.push(String(y));
    return keys;
  }
  if (p.groupBy === 'month') {
    let y = Number(p.from.slice(0, 4));
    let m = Number(p.from.slice(5, 7));
    const end = p.to.slice(0, 7);
    while (keys.length < 240) {
      const key = `${y}-${String(m).padStart(2, '0')}`;
      keys.push(key);
      if (key >= end) break;
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
    }
    return keys;
  }
  const d = new Date(p.from + 'T00:00:00Z');
  while (keys.length < 400) {
    const key = d.toISOString().slice(0, 10);
    keys.push(key);
    if (key >= p.to) break;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return keys;
}

/** Nhóm theo ngày quá dài thì đề xuất tháng/năm cho biểu đồ đọc được. */
export function fitGroup(p: Period): GroupBy {
  if (p.groupBy !== 'day') return p.groupBy;
  const days = (Date.parse(p.to) - Date.parse(p.from)) / 86400000 + 1;
  return days > 62 ? 'month' : 'day';
}

const STORE = 'sd-report-period';
/** Kỳ đã chọn giữ trong phiên trình duyệt để chuyển giữa các màn báo cáo không phải chọn lại. */
export function loadPeriod(fallback: Preset): Period {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) ?? 'null') as Period | null;
    if (saved && saved.preset) {
      const r = presetRange(saved.preset, saved.from, saved.to);
      return { ...saved, ...r };
    }
  } catch {
    /* bỏ qua: trình duyệt chặn lưu trữ */
  }
  return { preset: fallback, ...presetRange(fallback, '', ''), groupBy: 'day' };
}
export function savePeriod(p: Period) {
  try {
    sessionStorage.setItem(STORE, JSON.stringify(p));
  } catch {
    /* bỏ qua */
  }
}
