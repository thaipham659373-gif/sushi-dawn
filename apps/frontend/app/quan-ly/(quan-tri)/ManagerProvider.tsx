'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, isApiError } from '@/lib/api';
import type { ManagerAccount, ManagerSessionInfo } from '@/lib/manager-types';
import styles from './shell.module.css';

// Giữ phiên quản lý cho mọi trang trong /quan-ly (trừ trang đăng nhập):
// - XT04 (GET /auth/manager/session): biết ai đang đăng nhập và lấy csrfToken cho lệnh ghi.
//   401 → về trang đăng nhập (M28: không để lộ số liệu phía sau).
// Trang con dùng useManager() để đọc phiên, gọi API ghi (cần csrf) và hiện thông báo.
// Quản lý không có quyền phục vụ/thu tiền nên không nghe sự kiện bàn như web nhân viên.

type Toast = { id: number; text: string; tone: 'ok' | 'error' };

type ManagerContextValue = {
  account: ManagerAccount;
  csrf: string;
  /** Thời điểm phiên đăng nhập hết hạn (ISO). */
  expiresAt: string;
  notify: (text: string, tone?: Toast['tone']) => void;
  /** Gọi khi API trả 401 để chuyển về đăng nhập; trả true nếu đã xử lý. */
  handleAuthError: (error: unknown) => boolean;
  logout: () => Promise<void>;
};

const ManagerContext = createContext<ManagerContextValue | null>(null);

export function useManager() {
  const value = useContext(ManagerContext);
  if (!value) throw new Error('useManager() chỉ dùng bên trong ManagerProvider');
  return value;
}

export const managerLoginPath = (next?: string) =>
  '/quan-ly/dang-nhap' + (next && next !== '/quan-ly' ? '?tiep=' + encodeURIComponent(next) : '');

export function ManagerProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [info, setInfo] = useState<ManagerSessionInfo | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const leaving = useRef(false);

  const toLogin = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    router.replace(managerLoginPath(pathname));
  }, [router, pathname]);

  const handleAuthError = useCallback(
    (error: unknown) => {
      if (isApiError(error, 401)) {
        toLogin();
        return true;
      }
      return false;
    },
    [toLogin],
  );

  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    api<ManagerSessionInfo>('GET', '/auth/manager/session')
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
  }, [handleAuthError, attempt]);

  const notify = useCallback<ManagerContextValue['notify']>((text, tone = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 4500);
  }, []);

  const logout = useCallback(async () => {
    leaving.current = true;
    try {
      await api('DELETE', '/auth/manager/session', { csrf: info?.csrfToken });
    } catch {
      /* phiên đã hết thì coi như đã đăng xuất */
    }
    router.replace('/quan-ly/dang-nhap');
  }, [info, router]);

  const value = useMemo<ManagerContextValue | null>(
    () =>
      info
        ? {
            account: info.account,
            csrf: info.csrfToken,
            expiresAt: info.session.expiresAt,
            notify,
            handleAuthError,
            logout,
          }
        : null,
    [info, notify, handleAuthError, logout],
  );

  if (!value)
    return (
      <div className={styles.loading} role="status">
        {failed ? (
          <>
            <p>
              {typeof navigator !== 'undefined' && !navigator.onLine
                ? 'Thiết bị đang offline. Kết nối Wi-Fi hoặc 4G rồi thử lại.'
                : 'Không kết nối được máy chủ. Kiểm tra backend (cổng 4000) đang chạy rồi thử lại.'}
            </p>
            <button type="button" className="btn btn-ghost" onClick={() => setAttempt((n) => n + 1)}>
              Thử lại
            </button>
          </>
        ) : (
          'Đang kiểm tra phiên đăng nhập…'
        )}
      </div>
    );

  return (
    <ManagerContext.Provider value={value}>
      {children}
      <div className={styles.toasts} aria-live="polite">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`${styles.toast} ${toast.tone === 'error' ? styles.toastError : ''}`}
          >
            {toast.text}
          </div>
        ))}
      </div>
    </ManagerContext.Provider>
  );
}
