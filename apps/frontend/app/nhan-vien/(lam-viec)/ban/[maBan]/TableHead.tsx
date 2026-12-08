'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { StaffTable } from '@/lib/staff-types';
import { useStaff } from '../../StaffProvider';
import { stateChip } from '../../table-status';
import ui from '@/components/noi-bo/ui.module.css';

// Đầu trang dùng chung cho các trang của một bàn: nút về Bàn ăn, tiêu đề, nhãn trạng thái và
// thanh chuyển giữa Tổng quan / Khách & thời gian / Thiết bị / Bill & thu tiền.

export function TableHead({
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
  // `short`: nhãn ngắn cho điện thoại để 4 mục vừa một hàng.
  const tabs = [
    { href: base, label: 'Tổng quan', short: 'Tổng quan' },
    { href: `${base}/khach-thoi-gian`, label: 'Khách & thời gian', short: 'Khách' },
    { href: `${base}/thiet-bi`, label: 'Thiết bị', short: 'Thiết bị' },
    { href: `${base}/bill`, label: 'Bill & thu tiền', short: 'Bill' },
  ];
  const current = decodeURIComponent(pathname);
  return (
    <>
      <Link href="/nhan-vien" className={ui.back}>
        <ArrowLeft size={16} aria-hidden="true" />
        Bàn ăn
      </Link>
      <header className={`${ui.head} ${ui.headRow}`}>
        <div>
          <p className={ui.eyebrow}>PHỤC VỤ &amp; VẬN HÀNH</p>
          <h1>{title}</h1>
          {sub ? <p className={ui.sub}>{sub}</p> : null}
        </div>
        <span className={`${ui.chip} ${ui[chip.tone]}`}>
          <i aria-hidden="true" />
          {chip.text}
        </span>
      </header>
      {table.visitId ? (
        <nav className={`${ui.tabs} ${ui.tabsFill}`} aria-label={`Các phần của bàn ${table.code}`}>
          {tabs.map((tab) => {
            const active = current === decodeURIComponent(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={active ? ui.tabOn : ui.tab}
                aria-current={active ? 'page' : undefined}
                aria-label={tab.label}
              >
                <b className={ui.tabFull}>{tab.label}</b>
                <b className={ui.tabShort}>{tab.short}</b>
              </Link>
            );
          })}
        </nav>
      ) : null}
    </>
  );
}

/** Trạng thái chờ / không thấy bàn, dùng chung cho các trang của bàn. */
export function TableMissing({ code, loading }: { code: string; loading: boolean }) {
  return (
    <div className={ui.page}>
      <Link href="/nhan-vien" className={ui.back}>
        <ArrowLeft size={16} aria-hidden="true" />
        Bàn ăn
      </Link>
      {loading ? (
        <p className={ui.boxText}>Đang tải bàn {code}…</p>
      ) : (
        <div className={ui.box}>
          <h2>Không thấy bàn {code}</h2>
          <p className={ui.boxText}>Bàn có thể đã ngừng dùng. Quay lại danh sách để chọn bàn khác.</p>
        </div>
      )}
    </div>
  );
}

/** Bàn chưa có lượt mở: các trang Khách & thời gian, Thiết bị không có gì để làm. */
export function NoVisit({ table }: { table: StaffTable }) {
  return (
    <div className={ui.box}>
      <h2>Bàn {table.code} đang trống</h2>
      <p className={ui.boxText}>Mở lượt trước, rồi mới thêm khách, gia hạn hay xem thiết bị.</p>
      <p style={{ margin: '14px 0 0' }}>
        <Link href={`/nhan-vien/ban/${encodeURIComponent(table.code)}/mo-luot`} className="btn">
          Mở lượt {table.code}
        </Link>
      </p>
    </div>
  );
}
