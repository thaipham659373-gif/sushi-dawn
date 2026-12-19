'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { stateChip } from '@/views/staff/shared/table-status';
import type { StaffTable } from '@/models/types/staff';
import { usePathname } from 'next/navigation';

/** Controller của TableHead: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useTableHead({
  table,
  title,
  sub,
}: {
  table: StaffTable;
  title: string;
  sub?: React.ReactNode;
}) {
  const pathname = usePathname();
  const { now } = useStaff();
  const chip = stateChip(table, now);
  const base = `/nhan-vien/ban/${encodeURIComponent(table.code)}`;
  const tabs = [
    { href: base, label: 'Tổng quan', short: 'Tổng quan' },
    { href: `${base}/khach-thoi-gian`, label: 'Khách & thời gian', short: 'Khách' },
    { href: `${base}/thiet-bi`, label: 'Thiết bị', short: 'Thiết bị' },
    { href: `${base}/bill`, label: 'Bill & thu tiền', short: 'Bill' },
  ];
  const current = decodeURIComponent(pathname);
  return { chip, tabs, current };
}
