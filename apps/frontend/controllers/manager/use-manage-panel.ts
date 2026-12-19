'use client';

import { useManagerCommand } from '@/controllers/manager/use-manager-command';
import * as EmployeeModel from '@/models/employee.model';
import { PASSWORD_MIN } from '@/models/password';
import type { Employee } from '@/models/types/manager';
import { useEffect, useState } from 'react';

export type Notice = { tone: 'ok' | 'error'; text: string; password?: string };

/** Controller của ManagePanel: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useManagePanel({
  employee,
  onClose,
  refresh,
}: {
  employee: Employee;
  onClose: () => void;
  /** Tải lại danh sách + bản mới nhất của tài khoản này (etag mới). */
  refresh: () => Promise<void>;
}) {
  const { run, busy } = useManagerCommand();
  const [name, setName] = useState(employee.displayName);
  const [password, setPassword] = useState('');
  const [triedPassword, setTriedPassword] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    setName(employee.displayName);
    setPassword('');
    setTriedPassword(false);
    setConfirming(false);
    setNotice(null);
  }, [employee.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const patch = async (body: { displayName?: string; active?: boolean }, done: string) => {
    const result = await run('patch', EmployeeModel.updateEmployee(employee.id, body), {
      'If-Match': employee.etag,
    });
    if (result.error !== undefined) {
      if (result.status === 412 || result.status === 428) {
        await refresh();
        return setNotice({
          tone: 'error',
          text: 'Tài khoản vừa được đổi ở nơi khác. Đã tải lại bản mới nhất, kiểm tra rồi làm lại.',
        });
      }
      return setNotice({ tone: 'error', text: result.error });
    }
    setConfirming(false);
    setNotice({ tone: 'ok', text: done });
    await refresh();
  };
  const rename = (event: React.FormEvent) => {
    event.preventDefault();
    const value = name.trim();
    if (!value || value === employee.displayName || busy) return;
    void patch({ displayName: value }, `Đã đổi tên hiển thị thành "${value}".`);
  };
  const reset = async (event: React.FormEvent) => {
    event.preventDefault();
    setTriedPassword(true);
    if (password.length < PASSWORD_MIN || busy) return;
    const result = await run(
      'reset',
      EmployeeModel.resetCredentials(employee.id, {
        newPassword: password,
      }),
    );
    if (result.error !== undefined) return setNotice({ tone: 'error', text: result.error });
    setNotice({
      tone: 'ok',
      text: `Đã đặt lại mật khẩu. ${employee.displayName} bị đăng xuất khỏi mọi máy và đăng nhập lại bằng mật khẩu mới:`,
      password,
    });
    setPassword('');
    setTriedPassword(false);
    await refresh();
  };
  return {
    busy,
    name,
    setName,
    password,
    setPassword,
    triedPassword,
    confirming,
    setConfirming,
    notice,
    patch,
    rename,
    reset,
  };
}
