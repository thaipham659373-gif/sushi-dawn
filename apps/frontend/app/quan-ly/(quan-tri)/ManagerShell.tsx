'use client';

import {
  BarChart3,
  BookOpen,
  Clock3,
  Landmark,
  LayoutGrid,
  LogOut,
  QrCode,
  Receipt,
  Smartphone,
  UserCog,
  Users,
  UtensilsCrossed,
  Wallet,
  WifiOff,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LogoMark } from '@/components/Brand';
import { useManager } from './ManagerProvider';
import styles from '@/components/noi-bo/shell.module.css';

// Khung app quản lý (03-quan-ly): sidebar trái "QUẢN TRỊ & BÁO CÁO" (thu thành thanh ngang trên
// màn hẹp), thanh trên, vùng nội dung. Mất mạng thì hiện dải báo offline (M27).

type NavItem = { href: string; label: string; icon: typeof LayoutGrid; ready: boolean };

const NAV: NavItem[] = [
  { href: '/quan-ly', label: 'Tổng quan', icon: LayoutGrid, ready: true },
  { href: '/quan-ly/doanh-thu', label: 'Doanh thu', icon: BarChart3, ready: true },
  { href: '/quan-ly/tien-vao-ra', label: 'Tiền vào / ra', icon: Wallet, ready: true },
  { href: '/quan-ly/khach-hang', label: 'Khách hàng', icon: Users, ready: true },
  { href: '/quan-ly/thoi-gian', label: 'Thời gian phục vụ', icon: Clock3, ready: true },
  { href: '/quan-ly/bill', label: 'Bill & giao dịch', icon: Receipt, ready: true },
  { href: '/quan-ly/thuc-don', label: 'Thực đơn', icon: UtensilsCrossed, ready: true },
  { href: '/quan-ly/chinh-sach', label: 'Gói & chính sách', icon: BookOpen, ready: true },
  { href: '/quan-ly/nhan-vien', label: 'Tài khoản nhân viên', icon: UserCog, ready: true },
];
const SETTINGS: NavItem[] = [
  { href: '/quan-ly/ban', label: 'Bàn & mã QR', icon: QrCode, ready: true },
  { href: '/quan-ly/nhan-chuyen-khoan', label: 'Nhận chuyển khoản', icon: Landmark, ready: true },
  { href: '/quan-ly/cai-dat', label: 'Cài app & tài khoản', icon: Smartphone, ready: true },
];

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

export function ManagerShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { account, logout } = useManager();
  const isActive = (href: string) =>
    href === '/quan-ly' ? pathname === '/quan-ly' : pathname.startsWith(href);
  const short = initials(account.displayName) || 'QL';
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const item = ({ href, label, icon: Icon, ready }: NavItem) =>
    ready ? (
      <Link
        key={href}
        href={href}
        className={`${styles.link} ${isActive(href) ? styles.linkActive : ''}`}
        aria-current={isActive(href) ? 'page' : undefined}
      >
        <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
        <span>{label}</span>
      </Link>
    ) : (
      <span
        key={href}
        className={`${styles.link} ${styles.linkSoon}`}
        aria-disabled="true"
        title={`${label} · sắp có`}
      >
        <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
        <span>{label}</span>
      </span>
    );

  return (
    <div className={styles.app} data-role="manager">
      <aside className={styles.side}>
        <Link href="/quan-ly" className={styles.brand}>
          <LogoMark size={38} />
          <span className={styles.words}>
            <span className={styles.name}>Sushi Dawn</span>
            <span className={styles.tag}>SUSHI BUFFET</span>
          </span>
        </Link>
        <p className={styles.group}>QUẢN TRỊ & BÁO CÁO</p>
        <nav className={styles.nav} aria-label="Chức năng quản lý">
          {NAV.map(item)}
          <p className={styles.groupInner}>CÀI ĐẶT</p>
          {SETTINGS.map(item)}
        </nav>
        <div className={styles.user}>
          <span className={styles.avatar} aria-hidden="true">
            {short}
          </span>
          <span className={styles.userText}>
            <strong>{account.displayName}</strong>
            <small>Quản lý · Truy cập từ xa</small>
          </span>
        </div>
        <button type="button" className={styles.logout} onClick={() => void logout()}>
          <LogOut size={18} aria-hidden="true" />
          Đăng xuất
        </button>
      </aside>

      <div className={styles.main}>
        <header className={styles.top}>
          <p className={styles.crumb}>
            <span>Sushi Dawn</span>
            <span aria-hidden="true">/</span>
            <strong>Quản lý</strong>
          </p>
          <div className={styles.topRight}>
            <span className={styles.avatarSmall} title={account.displayName} aria-hidden="true">
              {short}
            </span>
            <button
              type="button"
              className={styles.logoutSmall}
              onClick={() => void logout()}
              aria-label="Đăng xuất"
            >
              <LogOut size={18} aria-hidden="true" />
            </button>
          </div>
        </header>
        {offline ? (
          <p className={styles.offline} role="status">
            <WifiOff size={18} aria-hidden="true" />
            Mất kết nối mạng. Số liệu đang hiện có thể đã cũ; lưu thay đổi sẽ không được cho tới khi có mạng
            lại.
          </p>
        ) : null}
        <main className={styles.content}>{children}</main>
        <footer className={styles.footer}>Sushi Dawn · Quản lý</footer>
      </div>
    </div>
  );
}
