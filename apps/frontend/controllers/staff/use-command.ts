'use client';

import { useCallback, useRef, useState } from 'react';
import { api, errorText, type Command } from '@/models/api';
import { uuid } from '@/models/uuid';
import { useStaff } from '@/controllers/staff/StaffProvider';

// Gửi lệnh ghi của nhân viên (duyệt, giao món, loại phần, bật/tắt món…):
// - Cùng một lệnh với cùng nội dung dùng lại Idempotency-Key cho tới khi thành công, nên bấm lại
//   sau lỗi mạng không ghi trùng. Thành công thì bỏ key: lần giao tiếp theo (dù cùng số phần) là
//   một lần giao mới.
// - Lỗi hiện bằng thông báo đỏ; hàm trả `undefined` để màn tự quyết có đóng form hay không.
// - Xong thì tải lại danh sách bàn (số đơn chờ, phần cần giao trên menu).

export function useCommand() {
  const { csrf, notify, refreshTables } = useStaff();
  const keys = useRef(new Map<string, string>());
  const [busy, setBusy] = useState<string | null>(null);

  const run = useCallback(
    async <T = unknown>(
      name: string,
      /** Lệnh do Model tạo, ví dụ BillModel.checkout(visitId, { … }). */
      { method, path, body }: Command,
      /** Với FormData (ảnh chứng từ) truyền chữ ký nội dung riêng vì FormData không JSON hóa được. */
      signatureOverride?: string,
    ): Promise<T | undefined> => {
      const signature = `${method} ${path} ${signatureOverride ?? JSON.stringify(body)}`;
      if (!keys.current.has(signature)) keys.current.set(signature, uuid());
      setBusy(name);
      try {
        const data = await api<T>(method, path, {
          body,
          csrf,
          idempotencyKey: keys.current.get(signature),
        });
        keys.current.delete(signature);
        void refreshTables();
        return (data ?? ({} as T)) as T;
      } catch (error) {
        notify(errorText(error), 'error');
        return undefined;
      } finally {
        setBusy(null);
      }
    },
    [csrf, notify, refreshTables],
  );

  return { run, busy, notify };
}
