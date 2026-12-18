'use client';

import { ApiError, errorText } from '@/models/api';
import * as AuthModel from '@/models/auth.model';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import type { Role } from '@/models/auth.model';

export type { Role };

export const ROLES: Record<
  Role,
  {
    idPrefix: string;
    headline: [string, string];
    lead: string;
    chip: string;
    title: string;
    sub: string;
    hint: string;
    help?: string;
  }
> = {
  staff: {
    idPrefix: 'sd-',
    headline: ['Mỗi bàn ăn,', 'một trải nghiệm tốt.'],
    lead: 'Mỗi nhân viên dùng tài khoản riêng · Chỉ làm việc qua mạng quán',
    chip: 'Dùng trong mạng quán',
    title: 'Đăng nhập nhân viên',
    sub: 'Sushi Dawn · Nhân viên',
    hint: 'Tài khoản do quản lý cấp',
  },
  manager: {
    idPrefix: 'sd-m',
    headline: ['Nắm tình hình quán,', 'ở bất cứ đâu.'],
    lead: 'Quản lý Sushi Dawn từ điện thoại hoặc máy tính · Báo cáo, thực đơn, chính sách, tài khoản',
    chip: 'Truy cập từ xa',
    title: 'Đăng nhập quản lý',
    sub: 'Sushi Dawn · Quản lý',
    hint: 'Tài khoản do quán quản trị · không dùng tài khoản nhân viên',
    help: 'Tài khoản bị khóa? Liên hệ người quản trị tài khoản của quán. Tài khoản nhân viên không đăng nhập được ở đây.',
  },
};

export const isNetworkDenied = (error: unknown) =>
  error instanceof ApiError &&
  error.status === 403 &&
  (error.code === 'NETWORK_DENIED' || /mạng quán|mạng đã cấu hình/i.test(error.serverMessage ?? ''));

/** Controller của LoginForm: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useLoginForm({
  role,
  next,
  networkDenied,
}: {
  role: Role;
  next: string;
  /** Màn hiện thay form khi backend báo máy không ở mạng quán (chỉ trang nhân viên truyền vào). */
  networkDenied?: ReactNode;
}) {
  const r = ROLES[role];
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [denied, setDenied] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const userRef = useRef<HTMLInputElement>(null);
  const watchNetwork = networkDenied !== undefined;
  useEffect(() => {
    let cancelled = false;
    AuthModel.session(role)
      .then(() => {
        if (!cancelled) router.replace(next);
      })
      .catch((e) => {
        if (cancelled) return;
        if (watchNetwork && isNetworkDenied(e)) setDenied(true);
        setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router, next, role, watchNetwork]);
  useEffect(() => {
    if (!checking) userRef.current?.focus();
  }, [checking]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending) return;
    const name = username.trim();
    if (name.length < 3) return setError('Nhập tên đăng nhập (ít nhất 3 ký tự).');
    if (!password) return setError('Nhập mật khẩu.');
    setSending(true);
    setError('');
    try {
      await AuthModel.login(role, name, password);
      router.replace(next);
    } catch (e) {
      if (watchNetwork && isNetworkDenied(e)) setDenied(true);
      else setError(errorText(e));
      setPassword('');
      setSending(false);
    }
  };
  return {
    r,
    checking,
    denied,
    username,
    setUsername,
    password,
    setPassword,
    show,
    setShow,
    sending,
    error,
    userRef,
    submit,
  };
}
