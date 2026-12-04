'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, isApiError } from '@/lib/api';
import type { Page, StaffAccount, StaffSessionInfo, StaffTable } from '@/lib/staff-types';
import { NetworkDenied } from '../NetworkDenied';
import styles from './shell.module.css';

// Giữ phiên nhân viên cho mọi trang trong /nhan-vien (trừ trang đăng nhập):
// - XT03 (GET /auth/staff/session): biết ai đang đăng nhập và lấy csrfToken cho lệnh ghi.
//   401 → về trang đăng nhập; 403 NETWORK_DENIED → báo cần mạng quán.
// - Danh sách bàn NV01 dùng chung cho sidebar (số đơn chờ…), màn Bàn ăn và chi tiết bàn.
//   SSE HT02 (/staff/events) gửi `state` mỗi khi danh sách bàn đổi (server kiểm tra 2 giây/lần).
//   Rớt SSE thì tự nối lại; trong lúc đó vẫn tải lại mỗi 15 giây cho chắc.
// Trang con dùng useStaff() để đọc dữ liệu, gọi API ghi (cần csrf) và hiện thông báo.

type Toast = { id: number; text: string; tone: 'ok' | 'error' };

type StaffContextValue = {
  account: StaffAccount;
  csrf: string;
  tables: StaffTable[];
  tablesLoaded: boolean;
  /** true khi đang nhận cập nhật trực tiếp (SSE). */
  live: boolean;
  /** Đổi mỗi 15 giây để các màn tính lại "còn N phút". */
  now: number;
  /** Tăng mỗi lần danh sách bàn đổi; màn khác dùng để biết khi nào cần tải lại dữ liệu riêng. */
  version: number;
  refreshTables: () => Promise<void>;
  notify: (text: string, tone?: Toast['tone']) => void;
  logout: () => Promise<void>;
};

const StaffContext = createContext<StaffContextValue | null>(null);

export function useStaff() {
  const value = useContext(StaffContext);
  if (!value) throw new Error('useStaff() chỉ dùng bên trong StaffProvider');
  return value;
}

export const loginPath = (next?: string) =>
  '/nhan-vien/dang-nhap' + (next && next !== '/nhan-vien' ? '?tiep=' + encodeURIComponent(next) : '');

export function StaffProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [info, setInfo] = useState<StaffSessionInfo | null>(null);
  const [denied, setDenied] = useState(false);
  const [tables, setTables] = useState<StaffTable[]>([]);
  const [tablesLoaded, setTablesLoaded] = useState(false);
  const [live, setLive] = useState(false);
  const [version, setVersion] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const lastTables = useRef('');
  const leaving = useRef(false);

  const toLogin = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    router.replace(loginPath(pathname));
  }, [router, pathname]);

  /** Xử lý lỗi chung: hết phiên → đăng nhập lại; ngoài mạng quán → màn báo mạng. */
  const handleAuthError = useCallback(
    (error: unknown) => {
      if (isApiError(error, 401)) {
        toLogin();
        return true;
      }
      if (isApiError(error, 403) && (error as { code?: string }).code === 'NETWORK_DENIED') {
        setDenied(true);
        return true;
      }
      return false;
    },
    [toLogin],
  );

  const applyTables = useCallback((page: Page<StaffTable>) => {
    const items = page.items.filter((t) => t.active !== false);
    const encoded = JSON.stringify(items);
    setTablesLoaded(true);
    if (encoded === lastTables.current) return;
    lastTables.current = encoded;
    setTables(items);
    setVersion((v) => v + 1);
  }, []);

  const refreshTables = useCallback(async () => {
    try {
      applyTables(await api<Page<StaffTable>>('GET', '/staff/tables?limit=100'));
    } catch (error) {
      handleAuthError(error); // lỗi mạng: giữ dữ liệu cũ, lần sau thử lại
    }
  }, [applyTables, handleAuthError]);

  // 1. Kiểm tra phiên
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    api<StaffSessionInfo>('GET', '/auth/staff/session')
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

  // 2. Danh sách bàn + SSE
  const signedIn = !!info;
  useEffect(() => {
    if (!signedIn) return;
    void refreshTables();
    let source: EventSource | null = null;
    let retry: number | undefined;
    let stopped = false;
    const open = () => {
      source = new EventSource('/api/v1/staff/events?limit=100');
      source.onopen = () => setLive(true);
      source.addEventListener('state', (event) => {
        try {
          applyTables(JSON.parse((event as MessageEvent<string>).data) as Page<StaffTable>);
          setLive(true);
        } catch {
          /* dữ liệu lỗi: bỏ qua */
        }
      });
      source.addEventListener('session-ended', () => {
        source?.close();
        toLogin();
      });
      source.onerror = () => {
        setLive(false);
        if (source?.readyState !== EventSource.CLOSED || stopped) return;
        retry = window.setTimeout(async () => {
          await refreshTables();
          if (!stopped && !leaving.current) open();
        }, 3000);
      };
    };
    open();
    const poll = window.setInterval(() => void refreshTables(), 15_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshTables();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      source?.close();
      window.clearTimeout(retry);
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [signedIn, applyTables, refreshTables, toLogin]);

  // 3. Đồng hồ cho "còn N phút" (màn dùng max(now, Date.now()) nên không bị chậm nhịp)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const notify = useCallback<StaffContextValue['notify']>((text, tone = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 4500);
  }, []);

  const logout = useCallback(async () => {
    leaving.current = true;
    try {
      await api('DELETE', '/auth/staff/session', { csrf: info?.csrfToken });
    } catch {
      /* phiên đã hết thì coi như đã đăng xuất */
    }
    router.replace('/nhan-vien/dang-nhap');
  }, [info, router]);

  const value = useMemo<StaffContextValue | null>(
    () =>
      info
        ? {
            account: info.account,
            csrf: info.csrfToken,
            tables,
            tablesLoaded,
            live,
            now,
            version,
            refreshTables,
            notify,
            logout,
          }
        : null,
    [info, tables, tablesLoaded, live, now, version, refreshTables, notify, logout],
  );

  if (denied) return <NetworkDenied />;
  if (!value)
    return (
      <div className={styles.loading} role="status">
        {failed ? (
          <>
            <p>Không kết nối được máy chủ. Kiểm tra backend (cổng 4000) đang chạy rồi thử lại.</p>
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
    <StaffContext.Provider value={value}>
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
    </StaffContext.Provider>
  );
}
