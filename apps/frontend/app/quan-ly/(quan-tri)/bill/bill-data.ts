// Hàm dùng chung cho màn Bill & giao dịch (quản lý chỉ xem).

/** Ngày kinh doanh: 09:00 hôm nay đến trước 09:00 hôm sau, giờ Việt Nam. */
export function businessDate(offsetDays = 0, now = Date.now()) {
  return new Date(now + 7 * 3600_000 - 9 * 3600_000 + offsetDays * 86400_000).toISOString().slice(0, 10);
}

export const STATUS_LABEL: Record<string, string> = {
  paid: 'Đã thu đủ',
  checkout: 'Chưa thu đủ',
  draft: 'Chưa chốt',
};

export const METHOD_LABEL: Record<string, string> = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản' };
export const REFUND_LABEL: Record<string, string> = {
  overpayment: 'Hoàn tiền nhận thừa',
  sale_reduction: 'Giảm giá bán (trả lại khách)',
};

/** Mã bill dài (SD9B53…) rút gọn trong danh sách; trang chi tiết hiện đủ. */
export const shortInvoice = (code: string) => (code.length > 14 ? code.slice(0, 12) + '…' : code);

const dayTime = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Ho_Chi_Minh',
});
/** "25/11/2026 10:47" giờ Việt Nam. */
export function dateTime(iso: string) {
  const p = Object.fromEntries(dayTime.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}
/** "2026-11-25" → "25/11/2026". */
export const dayLabel = (date: string) => date.split('-').reverse().join('/');

/** Gộp dòng bill: "Vé người lớn × 2". Tiền dòng là tổng dòng, không nhân lại. */
export function groupLines(
  items: { itemKind: string; description: string; amountVnd: string; quantity?: number }[],
) {
  const label = (item: (typeof items)[number]) => {
    if (item.itemKind === 'package') {
      if (/\(child\)/.test(item.description)) return 'Vé trẻ em';
      if (/\(adult\)/.test(item.description)) return 'Vé người lớn';
      return 'Vé buffet';
    }
    if (item.itemKind === 'upgrade') return 'Nâng gói 60 → 90 phút';
    if (item.itemKind === 'extension') return 'Gia hạn giờ gọi món';
    if (item.itemKind === 'holiday_discount') return 'Ưu đãi ngày lễ (miễn 1 vé)';
    return item.description;
  };
  const groups = new Map<string, { label: string; count: number; total: number }>();
  for (const item of items) {
    const key = label(item);
    const g = groups.get(key) ?? { label: key, count: 0, total: 0 };
    g.count += item.quantity ?? 1;
    g.total += Number(item.amountVnd);
    groups.set(key, g);
  }
  return [...groups.values()];
}
