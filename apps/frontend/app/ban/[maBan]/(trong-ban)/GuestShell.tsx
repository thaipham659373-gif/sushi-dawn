'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { TableBadge, TopBar } from '@/components/Brand';
import { api, errorText } from '@/lib/api';
import { keys, readLocal } from '@/lib/local';
import { useGuest } from './GuestProvider';
import styles from './shell.module.css';

// Khung chung của các trang trong bàn: thanh trên (Gọi nhân viên, mã bàn) và thanh
// điều hướng dưới (Thực đơn / Đơn đã gọi / Hóa đơn / Chat). Chat để thành tab thứ 4 thay cho
// nút nổi trong bản vẽ vì nút nổi che nút "Thêm" của thẻ món trên điện thoại.

export function GuestShell({ children }: { children: React.ReactNode }) {
  const { tableCode, session, csrf, notify } = useGuest();
  const pathname = usePathname();
  const base = `/ban/${encodeURIComponent(tableCode)}`;
  const [calling, setCalling] = useState(false);

  async function callStaff() {
    setCalling(true);
    try {
      // KH12: nếu đã có yêu cầu đang chờ, backend trả lại yêu cầu cũ (không tạo trùng).
      await api('POST', '/guest/current/assistance-requests', { csrf, body: {} });
      notify('Đã báo nhân viên, bạn đợi chút nhé.');
    } catch (error) {
      notify(errorText(error), { tone: 'error' });
    } finally {
      setCalling(false);
    }
  }

  const lastRead = readLocal<string>(keys.chatRead(session.visit.id));
  // Đang mở màn chat thì không hiện chấm tin mới (màn chat tự đánh dấu đã đọc).
  const unread =
    !pathname.endsWith('/chat') &&
    !!session.chatLastMessageAt &&
    (!lastRead || Date.parse(session.chatLastMessageAt) > Date.parse(lastRead));

  const tabs = [
    { href: `${base}/thuc-don`, label: 'Thực đơn', icon: <IconMenu /> },
    { href: `${base}/don`, label: 'Đơn đã gọi', icon: <IconList /> },
    { href: `${base}/hoa-don`, label: 'Hóa đơn', icon: <IconBill /> },
    { href: `${base}/chat`, label: 'Chat', icon: <IconChat />, dot: unread },
  ];

  return (
    <div className={styles.shell}>
      <TopBar>
        <button type="button" className={styles.callButton} onClick={callStaff} disabled={calling}>
          <IconBell />
          {calling ? 'Đang báo…' : 'Gọi nhân viên'}
        </button>
        <TableBadge code={tableCode} />
      </TopBar>

      <main className={styles.main}>{children}</main>

      <nav className={styles.nav} aria-label="Điều hướng">
        {tabs.map((tab) => {
          const current = pathname === tab.href || pathname.startsWith(tab.href + '/');
          return (
            <Link key={tab.href} href={tab.href} className={styles.tab} aria-current={current ? 'page' : undefined}>
              <span className={styles.tabIcon}>
                {tab.icon}
                {tab.dot ? <span className={styles.dot} /> : null}
              </span>
              {tab.label}
              {tab.dot ? <span className="sr-only">(có tin mới)</span> : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

const iconProps = {
  width: 19,
  height: 19,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};
const IconMenu = () => (
  <svg {...iconProps}>
    <path d="M5 3v7M8 3v7M11 3v7M5 7h6M8 10v11M18 3v18M18 3c-4 3-4 8 0 8" />
  </svg>
);
const IconList = () => (
  <svg {...iconProps}>
    <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
  </svg>
);
const IconBill = () => (
  <svg {...iconProps}>
    <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />
  </svg>
);
const IconBell = () => (
  <svg {...iconProps} width={16} height={16}>
    <path d="M6 17h12l-2-3V9a4 4 0 0 0-8 0v5zM10 21h4" />
  </svg>
);
const IconChat = () => (
  <svg {...iconProps}>
    <path d="M4 5h16v11H9l-5 4zM8 9h8M8 12h5" />
  </svg>
);
