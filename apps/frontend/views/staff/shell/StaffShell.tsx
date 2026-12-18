'use client';

import { useStaffShell } from '@/controllers/staff/use-staff-shell';
import { LogoMark } from '@/views/shared/Brand';
import styles from '@/views/shared/shell.module.css';
import { LogOut, Menu, X } from 'lucide-react';
import Link from 'next/link';

// Khung web nhân viên: sidebar trái, thanh trên có trạng thái kết nối, vùng làm việc ở giữa.
// Trên điện thoại (≤ 900px): sidebar ẩn, thay bằng thanh điều hướng cố định ở đáy màn hình
// (Bàn ăn, Đơn, Giao món, Thanh toán, Thêm) để bấm bằng ngón cái; "Thêm" mở bảng các mục còn lại.
// Số trên menu lấy từ danh sách bàn (NV01).

export function StaffShell({ children }: { children: React.ReactNode }) {
  const { account, live, logout, nav, isActive, short, more, moreActive, sheet, setSheet } = useStaffShell();
  // `short`: nhãn trên thanh đáy điện thoại; `bar`: có nằm trên thanh đáy không (còn lại vào "Thêm").
  // Đổi trang thì đóng bảng "Thêm"; phím Esc cũng đóng.
  // iPhone tự phóng to khi chạm vào ô nhập chữ nhỏ hơn 16px; thêm maximum-scale=1 để tắt việc đó
  // (Safari vẫn cho người dùng tự phóng to bằng hai ngón).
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
