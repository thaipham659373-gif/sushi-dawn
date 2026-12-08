'use client';

import {
  BookOpen,
  FileCheck2,
  LayoutGrid,
  ListChecks,
  LogOut,
  Menu,
  Printer,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LogoMark } from '@/components/Brand';
import { useStaff } from './StaffProvider';
import styles from '@/components/noi-bo/shell.module.css';

// Khung web nhân viên: sidebar trái, thanh trên có trạng thái kết nối, vùng làm việc ở giữa.
// Trên điện thoại (≤ 900px): sidebar ẩn, thay bằng thanh điều hướng cố định ở đáy màn hình
// (Bàn ăn, Đơn, Giao món, Thanh toán, Thêm) để bấm bằng ngón cái; "Thêm" mở bảng các mục còn lại.
// Số trên menu lấy từ danh sách bàn (NV01).

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

export function StaffShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { account, tables, live, logout } = useStaff();

  const sum = (pick: (t: (typeof tables)[number]) => number) => tables.reduce((n, t) => n + pick(t), 0);
  // `short`: nhãn trên thanh đáy điện thoại; `bar`: có nằm trên thanh đáy không (còn lại vào "Thêm").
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

  // Đổi trang thì đóng bảng "Thêm"; phím Esc cũng đóng.
  useEffect(() => setSheet(false), [pathname]);
  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSheet(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet]);

  // iPhone tự phóng to khi chạm vào ô nhập chữ nhỏ hơn 16px; thêm maximum-scale=1 để tắt việc đó
  // (Safari vẫn cho người dùng tự phóng to bằng hai ngón).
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

  return (
    <div className={styles.app} data-role="staff">
      <aside className={styles.side}>
        <Link href="/nhan-vien" className={styles.brand}>
          <LogoMark size={38} />
          <span className={styles.words}>
            <span className={styles.name}>Sushi Dawn</span>
            <span className={styles.tag}>SUSHI BUFFET</span>
          </span>
        </Link>
        <p className={styles.group}>VẬN HÀNH TẠI QUÁN</p>
        <nav className={styles.nav} aria-label="Chức năng nhân viên">
          {nav.map(({ href, label, icon: Icon, count }) => (
            <Link
              key={href}
              href={href}
              className={`${styles.link} ${isActive(href) ? styles.linkActive : ''}`}
              aria-current={isActive(href) ? 'page' : undefined}
            >
              <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
              <span>{label}</span>
              {count > 0 ? (
                <span key={count} className={`${styles.count} num pop-in`} aria-label={`${count} việc`}>
                  {count}
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
        <div className={styles.user}>
          <span className={styles.avatar} aria-hidden="true">
            {short}
          </span>
          <span className={styles.userText}>
            <strong>{account.displayName}</strong>
            <small>Nhân viên · Mạng quán</small>
          </span>
        </div>
        <button type="button" className={styles.logout} onClick={() => void logout()}>
          <LogOut size={18} aria-hidden="true" />
          Đăng xuất
        </button>
      </aside>

      <div className={styles.main}>
        <header className={styles.top}>
          <Link href="/nhan-vien" className={styles.topBrand} aria-label="Sushi Dawn · Bàn ăn">
            <LogoMark size={28} />
            <span>Sushi Dawn</span>
          </Link>
          <p className={styles.crumb}>
            <span>Sushi Dawn</span>
            <span aria-hidden="true">/</span>
            <strong>Nhân viên</strong>
          </p>
          <div className={styles.topRight}>
            <span className={`${styles.live} ${live ? '' : styles.liveOff}`} role="status">
              <i aria-hidden="true" />
              {live ? 'Đã kết nối' : 'Đang nối lại…'}
            </span>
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
        <main className={styles.content}>{children}</main>
        <footer className={styles.footer}>Sushi Dawn · Nhân viên</footer>
      </div>

      <nav className={styles.tabbar} aria-label="Điều hướng nhanh">
        {nav
          .filter((item) => item.bar)
          .map(({ href, label, short: text, icon: Icon, count }) => (
            <Link
              key={href}
              href={href}
              className={`${styles.barItem} ${isActive(href) ? styles.barActive : ''}`}
              aria-current={isActive(href) ? 'page' : undefined}
              aria-label={count > 0 ? `${label}, ${count} việc` : label}
            >
              <span className={styles.barIcon}>
                <Icon size={21} strokeWidth={1.9} aria-hidden="true" />
                {count > 0 ? (
                  <span key={count} className={`${styles.barBadge} num pop-in`} aria-hidden="true">
                    {count > 99 ? '99+' : count}
                  </span>
                ) : null}
              </span>
              {text}
            </Link>
          ))}
        <button
          type="button"
          className={`${styles.barItem} ${moreActive || sheet ? styles.barActive : ''}`}
          onClick={() => setSheet((v) => !v)}
          aria-expanded={sheet}
          aria-controls="sd-staff-more"
        >
          <span className={styles.barIcon}>
            <Menu size={21} strokeWidth={1.9} aria-hidden="true" />
          </span>
          Thêm
        </button>
      </nav>

      {sheet ? (
        <>
          <div className={styles.sheetBackdrop} onClick={() => setSheet(false)} aria-hidden="true" />
          <div className={styles.sheet} id="sd-staff-more" role="dialog" aria-modal="true" aria-label="Thêm">
            <div className={styles.sheetHead}>
              <span className={styles.avatar} aria-hidden="true">
                {short}
              </span>
              <span className={styles.userText}>
                <strong>{account.displayName}</strong>
                <small>Nhân viên · Mạng quán</small>
              </span>
              <button
                type="button"
                className={styles.sheetClose}
                onClick={() => setSheet(false)}
                aria-label="Đóng"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <nav className={styles.sheetNav} aria-label="Các mục khác">
              {more.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className={`${styles.link} ${isActive(href) ? styles.linkActive : ''}`}
                  aria-current={isActive(href) ? 'page' : undefined}
                >
                  <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              ))}
            </nav>
            <button type="button" className={styles.sheetLogout} onClick={() => void logout()}>
              <LogOut size={19} aria-hidden="true" />
              Đăng xuất
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
