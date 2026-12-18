'use client';

import * as AuthModel from '@/models/auth.model';
import styles from '@/views/shared/shell.module.css';
import { useCallback, useEffect, useState } from 'react';

// Phần chung của StaffProvider và ManagerProvider: kiểm tra phiên, màn chờ / lỗi kết nối, thông báo nhỏ.
// Mỗi bên vẫn tự quyết API phiên của mình (XT03 / XT04), cách xử lý 401 / 403 và dữ liệu riêng.

export type Toast = { id: number; text: string; tone: 'ok' | 'error' };

/** Hỏi phiên đăng nhập (XT03 / XT04) một lần (gọi lại khi bấm Thử lại). Lỗi 401 / 403 giao cho `handleAuthError` của từng bên. */
export function useSession<T>(role: AuthModel.Role, handleAuthError: (error: unknown) => boolean) {
  const [info, setInfo] = useState<T | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    AuthModel.session<T>(role)
      .then((data) => {
        if (!cancelled) setInfo(data);
      })
      .catch((error) => {
        if (cancelled) return;
        if (!handleAuthError(error)) setFailed(true); // mất mạng / máy chủ chưa chạy
      });
    return () => {
      cancelled = true;
    };
  }, [role, handleAuthError, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { info, failed, retry };
}

/** Thông báo nhỏ góc màn hình: giữ tối đa 3 cái, mỗi cái tự tắt sau 4,5 giây. */
export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const notify = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 4500);
  }, []);
  return { toasts, notify };
}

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
