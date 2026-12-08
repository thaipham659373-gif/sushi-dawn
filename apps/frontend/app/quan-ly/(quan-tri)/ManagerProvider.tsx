'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useMemo, useRef } from 'react';
import { api, isApiError } from '@/lib/api';
import type { ManagerAccount, ManagerSessionInfo } from '@/lib/manager-types';
import { SessionWait, Toasts, useSession, useToasts, type Toast } from '@/components/noi-bo/session';

// Giữ phiên quản lý cho mọi trang trong /quan-ly (trừ trang đăng nhập):
// - XT04 (GET /auth/manager/session): biết ai đang đăng nhập và lấy csrfToken cho lệnh ghi.
//   401 → về trang đăng nhập (M28: không để lộ số liệu phía sau).
// Trang con dùng useManager() để đọc phiên, gọi API ghi (cần csrf) và hiện thông báo.
// Quản lý không có quyền phục vụ/thu tiền nên không nghe sự kiện bàn như web nhân viên.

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
  const { toasts, notify } = useToasts();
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

  const { info, failed, retry } = useSession<ManagerSessionInfo>('/auth/manager/session', handleAuthError);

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

  if (!value) return <SessionWait failed={failed} onRetry={retry} offlineHint />;

  return (
    <ManagerContext.Provider value={value}>
      {children}
      <Toasts role="manager" toasts={toasts} />
    </ManagerContext.Provider>
  );
}
