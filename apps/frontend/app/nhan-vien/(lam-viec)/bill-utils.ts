import type { StaffInvoice } from '@/lib/staff-types';

// Gộp dòng bill để đọc nhanh: "Vé người lớn × 3 · 900.000đ". Tiền dòng là tổng dòng, không nhân lại.

type Line = NonNullable<StaffInvoice['items']>[number];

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

export const DOC_LABEL: Record<string, string> = {
  kitchen_ticket: 'Phiếu bếp',
  payment_provisional: 'Phiếu tạm tính + QR',
  payment_topup: 'Phiếu thu bù + QR',
  payment_bill: 'Bill đã thanh toán',
  paid_receipt: 'Bill đã thanh toán',
};

export const METHOD_LABEL = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản' } as const;

/** Chuỗi chỉ gồm chữ số → số; ô trống là 0. */
export const digits = (value: string) => Number(value.replace(/\D/g, '') || 0);
