'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { api, errorText, type Command } from '@/models/api';
import { uuid } from '@/models/uuid';
import { useCallback, useRef, useState } from 'react';

// Gửi lệnh ghi của quản lý (tạo/sửa tài khoản, đặt lại mật khẩu…):
// - Cùng lệnh, cùng nội dung dùng lại Idempotency-Key cho tới khi thành công → bấm lại sau lỗi
//   mạng không tạo trùng. Thành công thì bỏ key.
// - Trả { data } khi thành công, { error } khi lỗi (đã đổi sang câu tiếng Việt) để màn tự hiển thị
//   cạnh form; 401 thì tự chuyển về đăng nhập.

type Result<T> =
  | { data: T; error?: undefined; status?: undefined }
  | { data?: undefined; error: string; status: number };

export function useManagerCommand() {
  const { csrf, handleAuthError } = useManager();
  const keys = useRef(new Map<string, string>());
  const [busy, setBusy] = useState<string | null>(null);

  const run = useCallback(
    async <T = unknown>(
      name: string,
      /** Lệnh do Model tạo, ví dụ MenuModel.updateDish(id, { … }). */
      { method, path, body }: Command,
      headers?: Record<string, string>,
      /** FormData (ảnh) không JSON hóa được: truyền chữ ký nội dung riêng, ví dụ tên + cỡ tệp. */
      signatureOverride?: string,
    ): Promise<Result<T>> => {
      const content = signatureOverride ?? JSON.stringify(body);
      const signature = `${method} ${path} ${content} ${JSON.stringify(headers ?? {})}`;
      if (!keys.current.has(signature)) keys.current.set(signature, uuid());
      setBusy(name);
      try {
        const data = await api<T>(method, path, {
          body,
          csrf,
          headers,
          idempotencyKey: keys.current.get(signature),
        });
        keys.current.delete(signature);
        return { data: (data ?? ({} as T)) as T };
      } catch (error) {
        handleAuthError(error);
        const status = (error as { status?: number }).status ?? 0;
        return { error: errorText(error), status };
      } finally {
        setBusy(null);
      }
    },
    [csrf, handleAuthError],
  );

  return { run, busy };
}
