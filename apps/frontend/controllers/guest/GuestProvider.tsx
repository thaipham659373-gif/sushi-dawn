'use client';

import { isApiError } from '@/models/api';
import * as DeviceModel from '@/models/device.model';
import * as EventModel from '@/models/event.model';
import { keys, writeLocal } from '@/models/local';
import type { GuestSession } from '@/models/types/guest';
import styles from '@/views/guest/shell/shell.module.css';
import { TableBadge, TopBar } from '@/views/shared/Brand';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

// Giữ phiên khách cho mọi trang trong bàn (thực đơn, đơn, hóa đơn, chat):
// - Tải KH02 (GET /guest/current) lấy bàn, lượt, quyền gọi, csrfToken.
// - Mở SSE HT01 (/guest/events): mỗi khi lượt đổi, backend gửi `state` (giống KH02, không có
//   csrfToken); lượt đóng hoặc máy bị thu hồi thì gửi `session-ended`.
// - Mất kết nối SSE hoặc quay lại tab: gọi lại KH02 để biết phiên còn không.
// Trang con dùng hook useGuest() để đọc dữ liệu và gọi API ghi (cần csrf).

type Toast = { id: number; text: string; tone: 'ok' | 'error'; href?: string; linkText?: string };

type GuestContextValue = {
  tableCode: string;
  session: GuestSession;
  csrf: string;
  /** Giờ hiện tại theo đồng hồ máy chủ (ms), tránh sai khi điện thoại chỉnh giờ lệch. */
  now: () => number;
  refresh: () => Promise<void>;
  notify: (text: string, options?: { tone?: Toast['tone']; href?: string; linkText?: string }) => void;
};

const GuestContext = createContext<GuestContextValue | null>(null);

export function useGuest() {
  const value = useContext(GuestContext);
  if (!value) throw new Error('useGuest() chỉ dùng bên trong GuestProvider');
  return value;
}

/** Đánh dấu "máy này đang trong bàn" để phân biệt chưa vào bàn với phiên vừa kết thúc. */
const activeKey = (tableCode: string) => `sd:dang-trong-ban:${tableCode}`;

export function GuestProvider({ tableCode, children }: { tableCode: string; children: React.ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<GuestSession | null>(null);
  const [csrf, setCsrf] = useState('');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const offset = useRef(0);
  const ended = useRef(false);
  const base = `/ban/${encodeURIComponent(tableCode)}`;

  const end = useCallback(() => {
    if (ended.current) return;
    ended.current = true;
    router.replace(`${base}/ket-thuc`);
  }, [router, base]);

  const apply = useCallback(
    (data: GuestSession) => {
      if (data.table.code !== tableCode) {
        router.replace(`/ban/${encodeURIComponent(data.table.code)}/thuc-don`);
        return;
      }
      offset.current = Date.parse(data.serverTime) - Date.now();
      if (data.csrfToken) setCsrf(data.csrfToken);
      writeLocal(activeKey(tableCode), data.visit.id);
      setSession(data);
    },
    [router, tableCode],
  );

  const refresh = useCallback(async () => {
    try {
      apply(await DeviceModel.currentSession());
    } catch (error) {
      if (!isApiError(error, 401)) return; // lỗi mạng: giữ nguyên, lần sau thử lại
      let wasInside = false;
      try {
        wasInside = !!window.localStorage.getItem(activeKey(tableCode));
      } catch {
        /* bỏ qua */
      }
      if (wasInside) end();
      else router.replace(base); // chưa vào bàn trên máy này → bước nhập tên
    }
  }, [apply, end, router, base, tableCode]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const visitId = session?.visit.id;
  useEffect(() => {
    if (!visitId) return;
    let source: EventSource | null = null;
    let retry: number | undefined;
    let stopped = false;
    const open = () => {
      source = EventModel.guestEvents();
      source.addEventListener('state', (event) => {
        try {
          apply(JSON.parse((event as MessageEvent<string>).data) as GuestSession);
        } catch {
          /* dữ liệu lỗi: bỏ qua, lần sau server gửi lại */
        }
      });
      source.addEventListener('session-ended', () => {
        source?.close();
        end();
      });
      source.onerror = () => {
        // EventSource tự nối lại khi rớt mạng; chỉ tự xử lý khi nó đã đóng hẳn (vd. 401).
        if (source?.readyState !== EventSource.CLOSED || stopped) return;
        retry = window.setTimeout(async () => {
          await refresh();
          if (!stopped && !ended.current) open();
        }, 3000);
      };
    };
    open();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      source?.close();
      window.clearTimeout(retry);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [visitId, apply, end, refresh]);

  const notify = useCallback<GuestContextValue['notify']>((text, options = {}) => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-2), { id, text, tone: options.tone ?? 'ok', ...options }]);
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 4500);
  }, []);

  const value = useMemo<GuestContextValue | null>(
    () =>
      session ? { tableCode, session, csrf, now: () => Date.now() + offset.current, refresh, notify } : null,
    [tableCode, session, csrf, refresh, notify],
  );

  if (!value)
    return (
      <div className={styles.loading}>
        <TopBar>
          <TableBadge code={tableCode} />
        </TopBar>
        <p role="status">Đang mở bàn {tableCode}…</p>
      </div>
    );

  return (
    <GuestContext.Provider value={value}>
      {children}
      <div className={styles.toasts} aria-live="polite">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`${styles.toast} ${toast.tone === 'error' ? styles.toastError : ''}`}
          >
            <span>{toast.text}</span>
            {toast.href ? (
              <a href={toast.href} onClick={(e) => (e.preventDefault(), router.push(toast.href!))}>
                {toast.linkText ?? 'Xem'}
              </a>
            ) : null}
          </div>
        ))}
      </div>
    </GuestContext.Provider>
  );
}

/** Gọi khi phiên đã kết thúc để dọn dữ liệu tạm của bàn trên máy. */
export function clearTableData(tableCode: string, visitId?: string | null) {
  writeLocal(activeKey(tableCode), null);
  if (visitId) {
    writeLocal(keys.cart(visitId), null);
    writeLocal(keys.chatRead(visitId), null);
  }
}

export function readActiveVisit(tableCode: string): string | null {
  try {
    const raw = window.localStorage.getItem(activeKey(tableCode));
    return raw ? (JSON.parse(raw) as string) : null;
  } catch {
    return null;
  }
}
