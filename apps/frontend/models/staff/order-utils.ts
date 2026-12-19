import type { Tone } from '@/views/staff/shared/table-status';
import type { StaffOrder, StaffOrderItem, StaffOrderStatus, StaffTable } from '@/models/types/staff';

// Cách hiển thị đơn dùng chung cho danh sách đơn, chi tiết đơn, giao món và chi tiết bàn.

export const ORDER_STATUS: Record<StaffOrderStatus, { text: string; tone: Tone }> = {
  pending: { text: 'Chờ duyệt', tone: 'amber' },
  approved: { text: 'Đang phục vụ', tone: 'blue' },
  completed: { text: 'Hoàn tất', tone: 'green' },
  rejected: { text: 'Đã từ chối', tone: 'red' },
  cancelled: { text: 'Đã hủy', tone: 'gray' },
};

/** "3 món / 7 phần" theo lượng khách đặt. */
export const orderSize = (items: StaffOrderItem[]) =>
  `${items.length} món / ${items.reduce((n, i) => n + i.requestedQuantity, 0)} phần`;

/** Mã bàn của lượt (chỉ biết được khi lượt còn mở). */
export const tableOf = (visitId: string, tables: StaffTable[]) =>
  tables.find((t) => t.visitId === visitId)?.code ?? null;

export const orderHref = (order: Pick<StaffOrder, 'id'>) => `/nhan-vien/don/${order.id}`;

/** Lý do loại phần hay dùng; nhân viên vẫn tự nhập được lý do khác. */
export const EXCLUSION_REASONS = ['Hết món', 'Bếp không làm kịp', 'Thiếu nguyên liệu'];
