'use client';

import type { Toast } from '@/controllers/shared/session';
import styles from '@/views/shared/shell.module.css';

// VIEW chung của nhân viên và quản lý: thông báo nhỏ góc màn hình + màn chờ kiểm tra phiên.

/** Các thông báo nhỏ (tối đa 3) do useToasts() giữ. */
export function Toasts({ role, toasts }: { role: 'staff' | 'manager'; toasts: Toast[] }) {
  return (
    <div className={styles.toasts} data-role={role} aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`${styles.toast} ${toast.tone === 'error' ? styles.toastError : ''}`}>
          {toast.text}
        </div>
      ))}
    </div>
  );
}

/** Màn chờ trong lúc kiểm tra phiên; lỗi kết nối thì có nút Thử lại. */
export function SessionWait({
  failed,
  onRetry,
  offlineHint = false,
}: {
  failed: boolean;
  onRetry: () => void;
  /** Báo riêng khi thiết bị mất mạng (app quản lý dùng ngoài quán). */
  offlineHint?: boolean;
}) {
  return (
    <div className={styles.loading} role="status">
      {failed ? (
        <>
          <p>
            {offlineHint && typeof navigator !== 'undefined' && !navigator.onLine
              ? 'Thiết bị đang offline. Kết nối Wi-Fi hoặc 4G rồi thử lại.'
              : 'Không kết nối được máy chủ. Kiểm tra backend (cổng 4000) đang chạy rồi thử lại.'}
          </p>
          <button type="button" className="btn btn-ghost" onClick={onRetry}>
            Thử lại
          </button>
        </>
      ) : (
        'Đang kiểm tra phiên đăng nhập…'
      )}
    </div>
  );
}
