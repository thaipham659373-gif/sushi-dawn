'use client';

import { useManagerCommand } from '@/controllers/manager/use-manager-command';
import * as EmployeeModel from '@/models/employee.model';
import { PASSWORD_MIN } from '@/models/password';
import { useState } from 'react';

export type Created = { displayName: string; username: string; password: string };

export const USERNAME = /^[a-z0-9_.-]{3,80}$/;

/** Controller của CreatePanel: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useCreatePanel({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (c: Created) => void;
}) {
  const { run, busy } = useManagerCommand();
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const name = displayName.trim();
  const user = username.trim().toLowerCase();
  const problems = [
    !name && 'nhập tên hiển thị',
    !USERNAME.test(user) && 'nhập tên đăng nhập hợp lệ',
    password.length < PASSWORD_MIN && `đặt mật khẩu từ ${PASSWORD_MIN} ký tự`,
  ].filter(Boolean) as string[];
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setTried(true);
    setError('');
    if (problems.length || busy) return;
    const result = await run(
      'create',
      EmployeeModel.createEmployee({
        username: user,
        displayName: name,
        initialPassword: password,
      }),
    );
    if (result.error !== undefined)
      return setError(
        result.status === 409 ? `Tên đăng nhập "${user}" đã có người dùng. Chọn tên khác.` : result.error,
      );
    onCreated({ displayName: name, username: user, password });
  };
  return {
    busy,
    displayName,
    setDisplayName,
    username,
    setUsername,
    password,
    setPassword,
    tried,
    error,
    name,
    user,
    problems,
    submit,
  };
}
