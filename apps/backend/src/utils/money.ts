// =============================================================================
// TIỆN ÍCH · Tính tiền bằng BigInt và ngày kinh doanh (09:00 -> 09:00)
// -----------------------------------------------------------------------------
// Luồng: đọc tiền dạng chuỗi -> tính phần thu / tiền thừa hoặc tổng vé / phí / ưu đãi
// -> trả số tiền hoặc ngày kinh doanh.
// =============================================================================
import { check } from './errors.js';
export const money = (value: unknown) => BigInt(String(value));
export function businessDate(date: Date): string {
  return new Date(date.getTime() + 7 * 3600000 - 9 * 3600000).toISOString().slice(0, 10);
}
export function paymentSplit(received: bigint, remaining: bigint, method: string) {
  check(received > 0n && remaining > 0n, 'Bill không còn tiền cần thu');
  const applied = received < remaining ? received : remaining;
  return { applied, change: method === 'cash' ? received - applied : 0n };
}
export function priceBill(tickets: any[], charges: any[], holiday: boolean) {
  const valid = tickets.filter((t) => !t.invalidated_at);
  const totals = new Map<string, bigint>();
  const items = valid.map((t) => {
    totals.set(t.id, money(t.initial_amount_vnd));
    return {
      ticket_id: t.id,
      item_kind: 'package',
      description: `Vé ${t.ticket_no} (${t.age_category})`,
      amount_vnd: String(t.initial_amount_vnd),
      source_id: t.id,
    };
  });
  for (const c of charges) {
    if (!totals.has(c.ticket_id)) continue;
    const amount = money(c.effective_amount_vnd ?? c.amount_vnd);
    items.push({
      ticket_id: c.ticket_id,
      item_kind: c.charge_kind,
      description: c.charge_kind === 'upgrade' ? 'Nâng gói' : 'Gia hạn',
      amount_vnd: String(amount),
      source_id: c.id,
    });
    if (c.charge_kind === 'upgrade') totals.set(c.ticket_id, totals.get(c.ticket_id)! + amount);
  }
  if (holiday && valid.length >= 4) {
    const cheapest = [...totals].sort((a, b) =>
      a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[0].localeCompare(b[0]),
    )[0]!;
    items.push({
      ticket_id: cheapest[0],
      item_kind: 'holiday_discount',
      description: 'Miễn một vé rẻ nhất, không miễn gia hạn',
      amount_vnd: String(-cheapest[1]),
      source_id: cheapest[0],
    });
  }
  return { items, total: items.reduce((s, x) => s + money(x.amount_vnd), 0n).toString() };
}
