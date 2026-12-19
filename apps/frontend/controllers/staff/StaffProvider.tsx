'use client';

import { SessionWait, Toasts } from '@/views/shared/SessionViews';
import * as AuthModel from '@/models/auth.model';
import * as EventModel from '@/models/event.model';
import * as TableModel from '@/models/table.model';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { isApiError } from '@/models/api';
import type { Page, StaffAccount, StaffSessionInfo, StaffTable } from '@/models/types/staff';
import { NetworkDenied } from '@/views/staff/network/NetworkDenied';
import { useSession, useToasts, type Toast } from '@/controllers/shared/session';

// Giữ phiên nhân viên cho mọi trang trong /nhan-vien (trừ trang đăng nhập):
// - XT03 (GET /auth/staff/session): biết ai đang đăng nhập và lấy csrfToken cho lệnh ghi.
//   401 → về trang đăng nhập; 403 NETWORK_DENIED → báo cần mạng quán.
// - Danh sách bàn NV01 dùng chung cho sidebar (số đơn chờ…), màn Bàn ăn và chi tiết bàn.
//   SSE HT02 (/staff/events) gửi `state` mỗi khi danh sách bàn đổi (server kiểm tra 2 giây/lần).
//   Rớt SSE thì tự nối lại; trong lúc đó vẫn tải lại mỗi 15 giây cho chắc.
// Trang con dùng useStaff() để đọc dữ liệu, gọi API ghi (cần csrf) và hiện thông báo.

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
  const [denied, setDenied] = useState(false);
  const [tables, setTables] = useState<StaffTable[]>([]);
  const [tablesLoaded, setTablesLoaded] = useState(false);
  const [live, setLive] = useState(false);
  const [version, setVersion] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const { toasts, notify } = useToasts();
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
      applyTables(await TableModel.staffTables());
    } catch (error) {
      handleAuthError(error); // lỗi mạng: giữ dữ liệu cũ, lần sau thử lại
    }
  }, [applyTables, handleAuthError]);

  // 1. Kiểm tra phiên (XT03)
  const { info, failed, retry } = useSession<StaffSessionInfo>('staff', handleAuthError);

  // 2. Danh sách bàn + SSE
  const signedIn = !!info;
  useEffect(() => {
    if (!signedIn) return;
    void refreshTables();
    let source: EventSource | null = null;
    let retry: number | undefined;
    let stopped = false;
    const open = () => {
      source = EventModel.staffEvents();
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

  const logout = useCallback(async () => {
    leaving.current = true;
    try {
      await AuthModel.logout('staff', info?.csrfToken);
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
  if (!value) return <SessionWait failed={failed} onRetry={retry} />;

  return (
    <StaffContext.Provider value={value}>
      {children}
      <Toasts role="staff" toasts={toasts} />
    </StaffContext.Provider>
  );
}
