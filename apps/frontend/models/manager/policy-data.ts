import type { Policy, PolicyDetail, PolicyRate } from '@/models/types/manager';

// Hàm dùng chung cho các màn Gói & chính sách.

export const RATE_KEYS = [
  { kind: 'package', minutes: 60, label: 'Gói 60 phút' },
  { kind: 'package', minutes: 90, label: 'Gói 90 phút' },
  { kind: 'extension', minutes: 30, label: 'Gia hạn 30 phút' },
  { kind: 'extension', minutes: 60, label: 'Gia hạn 60 phút' },
] as const;

export type RateKey = (typeof RATE_KEYS)[number];

/** Giá của một loại vé / gia hạn theo nhóm tuổi (chuỗi số VND) hoặc null nếu thiếu. */
export const rateOf = (rates: PolicyRate[], kind: string, minutes: number, age: 'adult' | 'child') =>
  rates.find((r) => r.rateKind === kind && r.durationMinutes === minutes && r.ageCategory === age)
    ?.amountVnd ?? null;

/** Giá trẻ em = giá người lớn × tỷ lệ trả / 100; server yêu cầu chia hết (ra số đồng tròn). */
export function childAmount(adult: string, payPercent: number): string | null {
  if (!/^\d+$/.test(adult)) return null;
  const product = BigInt(adult) * BigInt(payPercent);
  return product % 100n === 0n ? (product / 100n).toString() : null;
}

/** Phân loại phiên bản: đang áp dụng (bản công bố có hiệu lực mới nhất), hẹn giờ, đã thay thế, nháp. */
export type PolicyState = 'current' | 'scheduled' | 'past' | 'draft';
export function classify(policies: Policy[], now = Date.now()) {
  const live = policies
    .filter((p) => p.status !== 'draft' && Date.parse(p.effectiveAt) <= now)
    .sort((a, b) => Date.parse(b.effectiveAt) - Date.parse(a.effectiveAt))[0];
  const state = (p: Policy): PolicyState =>
    p.status === 'draft'
      ? 'draft'
      : p.id === live?.id
        ? 'current'
        : Date.parse(p.effectiveAt) > now
          ? 'scheduled'
          : 'past';
  return { currentId: live?.id ?? null, state };
}

export const STATE_LABEL: Record<PolicyState, string> = {
  current: 'Đang áp dụng',
  scheduled: 'Đã hẹn giờ',
  past: 'Đã thay thế',
  draft: 'Bản nháp',
};

const dayTime = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Ho_Chi_Minh',
});
/** "25/11/2026 10:47" theo giờ Việt Nam (đặt giờ trước ngày cho dễ đọc). */
export function dateTime(iso: string) {
  const parts = Object.fromEntries(dayTime.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

/** ISO ↔ giá trị ô datetime-local theo giờ Việt Nam (UTC+7, không đổi giờ mùa hè). */
export const toLocalInput = (iso: string) =>
  new Date(Date.parse(iso) + 7 * 3600_000).toISOString().slice(0, 16);
export const fromLocalInput = (value: string) => (value ? new Date(value + ':00+07:00').toISOString() : '');

/** Mã phiên bản dễ đọc, ví dụ CS-20261125-104731 (giờ Việt Nam). */
export const newVersionCode = () =>
  'CS-' +
  toLocalInput(new Date().toISOString()).replace(/[-:]/g, '').replace('T', '-') +
  new Date().getSeconds().toString().padStart(2, '0');

/** Mã cũ dạng POL-<uuid> rút gọn cho dễ nhìn. */
export const shortCode = (code: string) => (code.startsWith('POL-') ? code.slice(0, 12) + '…' : code);

/** Thân QL22 / QL23 từ một chính sách (dùng để sao chép bản hiện hành sang nháp mới). */
export const ratesBody = (rates: PolicyRate[]) =>
  rates.map((r) => ({
    kind: r.rateKind,
    minutes: r.durationMinutes,
    age: r.ageCategory,
    amount: r.amountVnd,
  }));

export type Detail = PolicyDetail['policy'];
