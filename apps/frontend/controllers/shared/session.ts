'use client';

import * as AuthModel from '@/models/auth.model';
import { useCallback, useEffect, useState } from 'react';

// Phần chung của StaffProvider và ManagerProvider: kiểm tra phiên, thông báo nhỏ (giao diện ở
// views/shared/SessionViews.tsx).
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
