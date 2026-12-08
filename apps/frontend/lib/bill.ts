// Hiển thị bill dùng chung cho nhân viên và quản lý.

/** Tên phương thức thanh toán / hoàn tiền. */
export const METHOD_LABEL: Record<string, string> = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản' };

type Line = { itemKind: string; description: string; amountVnd: string; quantity?: number };

/** Đổi dòng bill kỹ thuật ("Vé 1 (adult)") thành chữ dễ đọc ("Vé người lớn"). */
export function lineLabel(item: Line) {
  if (item.itemKind === 'package') {
    if (/\(child\)/.test(item.description)) return 'Vé trẻ em';
    if (/\(adult\)/.test(item.description)) return 'Vé người lớn';
    return 'Vé buffet';
  }
  if (item.itemKind === 'upgrade') return 'Nâng gói 60 → 90 phút';
  if (item.itemKind === 'extension') return 'Gia hạn giờ gọi món';
  if (item.itemKind === 'holiday_discount') return 'Ưu đãi ngày lễ (miễn 1 vé)';
  return item.description;
}

/** Gộp dòng bill để đọc nhanh: "Vé người lớn × 3 · 900.000đ". Tiền dòng là tổng dòng, không nhân lại. */
export function groupLines(items: Line[] = []) {
  const groups = new Map<string, { label: string; count: number; total: number }>();
  for (const item of items) {
    const label = lineLabel(item);
    const g = groups.get(label) ?? { label, count: 0, total: 0 };
    g.count += item.quantity ?? 1;
    g.total += Number(item.amountVnd);
    groups.set(label, g);
  }
  return [...groups.values()];
}
