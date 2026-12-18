'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { BookOpen, FileCheck2, LayoutGrid, ListChecks, Printer, UtensilsCrossed, Wallet } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/** Controller của StaffShell: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useStaffShell() {
  const pathname = usePathname();
  const { account, tables, live, logout } = useStaff();
  const sum = (pick: (t: (typeof tables)[number]) => number) => tables.reduce((n, t) => n + pick(t), 0);
  const nav = [
    { href: '/nhan-vien', label: 'Bàn ăn', short: 'Bàn ăn', icon: LayoutGrid, count: 0, bar: true },
    {
      href: '/nhan-vien/don',
      label: 'Đơn cần xử lý',
      short: 'Đơn',
      icon: ListChecks,
      count: sum((t) => t.pendingOrders),
      bar: true,
    },
    {
      href: '/nhan-vien/giao-mon',
      label: 'Giao món',
      short: 'Giao món',
      icon: UtensilsCrossed,
      count: sum((t) => t.remainingPortions),
      bar: true,
    },
    {
      href: '/nhan-vien/con-het',
      label: 'Còn / hết món',
      short: 'Còn / hết',
      icon: BookOpen,
      count: 0,
      bar: false,
    },
    {
      href: '/nhan-vien/thanh-toan',
      label: 'Thanh toán',
      short: 'Thanh toán',
      icon: Wallet,
      count: sum((t) => t.paymentRequests),
      bar: true,
    },
    {
      href: '/nhan-vien/hang-doi-in',
      label: 'Hàng đợi in',
      short: 'In',
      icon: Printer,
      count: 0,
      bar: false,
    },
    {
      href: '/nhan-vien/doi-chieu',
      label: 'Đối chiếu giấy',
      short: 'Đối chiếu',
      icon: FileCheck2,
      count: 0,
      bar: false,
    },
  ];
  const isActive = (href: string) =>
    href === '/nhan-vien'
      ? pathname === '/nhan-vien' || pathname.startsWith('/nhan-vien/ban/')
      : pathname.startsWith(href);
  const short = initials(account.displayName) || 'NV';
  const more = nav.filter((item) => !item.bar);
  const moreActive = more.some((item) => isActive(item.href));
  const [sheet, setSheet] = useState(false);
  useEffect(() => setSheet(false), [pathname]);
  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSheet(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet]);
  useEffect(() => {
    if (!/iPhone|iPad|iPod/.test(navigator.userAgent)) return;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!meta || meta.content.includes('maximum-scale')) return;
    const before = meta.content;
    meta.content = `${before}, maximum-scale=1`;
    return () => {
      meta.content = before;
    };
  }, []);
  return { account, live, logout, nav, isActive, short, more, moreActive, sheet, setSheet };
}
