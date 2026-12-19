'use client';

import type { Toast } from '@/controllers/guest/GuestProvider';
import styles from '@/views/guest/shell/shell.module.css';
import { TableBadge, TopBar } from '@/views/shared/Brand';

// VIEW khung của máy khách, do GuestProvider (controller) chọn hiển thị:
// - GuestLoading: lúc đang mở bàn (chưa có phiên).
// - GuestToasts : thông báo nhỏ, có thể kèm link (ví dụ "Xem đơn").

export function GuestLoading({ tableCode }: { tableCode: string }) {
  return (
    <div className={styles.loading}>
      <TopBar>
        <TableBadge code={tableCode} />
      </TopBar>
      <p role="status">Đang mở bàn {tableCode}…</p>
    </div>
  );
}

export function GuestToasts({ toasts, onOpen }: { toasts: Toast[]; onOpen: (href: string) => void }) {
  return (
    <div className={styles.toasts} aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`${styles.toast} ${toast.tone === 'error' ? styles.toastError : ''}`}>
          <span>{toast.text}</span>
          {toast.href ? (
            <a href={toast.href} onClick={(e) => (e.preventDefault(), onOpen(toast.href!))}>
              {toast.linkText ?? 'Xem'}
            </a>
          ) : null}
        </div>
      ))}
    </div>
  );
}
