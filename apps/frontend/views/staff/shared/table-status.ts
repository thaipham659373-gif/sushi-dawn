import type { StaffTable } from '@/models/types/staff';
import { clock, minutesLeft } from '@/views/shared/format';

// VIEW · Cách hiển thị trạng thái một bàn (nhãn góc thẻ, việc cần làm, dòng mô tả), dùng chung cho
// màn Bàn ăn, chi tiết bàn và hàng đợi in. Chỉ đổi dữ liệu bàn thành chữ / màu, không gọi API.

export type Tone = 'gray' | 'green' | 'amber' | 'red' | 'blue';

/** Nhãn trạng thái ở góc thẻ bàn. Hết giờ gọi món, đã chốt, đã thu đủ là các mốc khác nhau. */
export function stateChip(table: StaffTable, now: number): { text: string; tone: Tone } {
  switch (table.state) {
    case 'empty':
      return { text: 'Trống', tone: 'gray' };
    case 'serving': {
      const left = table.orderDeadline ? minutesLeft(table.orderDeadline, Math.max(now, Date.now())) : 0;
      if (left <= 0) return { text: 'Hết giờ', tone: 'red' };
      return { text: `Còn ${left} phút`, tone: left <= 10 ? 'amber' : 'green' };
    }
    case 'expired':
      return { text: 'Hết giờ', tone: 'red' };
    case 'checkout':
      return { text: 'Đã chốt bill', tone: 'amber' };
    case 'paid':
      return { text: 'Đã thu đủ · Chờ khách rời', tone: 'blue' };
  }
}

/** Các việc nhân viên cần làm ở bàn, theo thứ tự ưu tiên. */
export function tableTasks(table: StaffTable): string[] {
  const tasks: string[] = [];
  if (table.assistanceRequests) tasks.push('Khách gọi nhân viên');
  if (table.pendingOrders) tasks.push(`${table.pendingOrders} đơn cần duyệt`);
  if (table.remainingPortions) tasks.push(`${table.remainingPortions} phần cần giao`);
  if (table.paymentRequests) tasks.push('Có yêu cầu thanh toán');
  if (table.hasNewGuestMessage) tasks.push('Tin nhắn mới');
  return tasks;
}

export const needsAttention = (table: StaffTable) => tableTasks(table).length > 0;

/** Dòng mô tả khi bàn không có việc gấp. */
export function quietLine(table: StaffTable): string {
  switch (table.state) {
    case 'empty':
      return 'Trống · Sẵn sàng đón khách';
    case 'serving':
      return table.orderDeadline
        ? `Đang phục vụ · Hết giờ gọi món ${clock(table.orderDeadline)}`
        : 'Đang phục vụ';
    case 'expired':
      return table.orderDeadline ? `Hết giờ gọi món lúc ${clock(table.orderDeadline)}` : 'Hết giờ gọi món';
    case 'checkout':
      return 'Đã chốt bill · Chờ thu tiền';
    case 'paid':
      return 'Đã thu đủ · Khách còn ngồi';
  }
}

/** "4 khách · Gói 60 phút · 3 máy" (thêm số người đã rời nếu có). */
export function guestLine(table: StaffTable): string {
  const parts = [`${table.remainingGuests} khách`];
  const left = table.participants - table.remainingGuests;
  if (left > 0) parts[0] += ` (${left} đã rời)`;
  if (table.currentPackageMinutes) parts.push(`Gói ${table.currentPackageMinutes} phút`);
  parts.push(`${table.deviceCount} máy`);
  return parts.join(' · ');
}
