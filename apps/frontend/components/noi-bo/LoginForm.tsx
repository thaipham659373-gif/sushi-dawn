'use client';

import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LogoMark } from '@/components/Brand';
import { ApiError, api, errorText } from '@/lib/api';
import styles from './login.module.css';

// Màn đăng nhập dùng chung cho nhân viên (S01 · XT01) và quản lý (M01/M02 · XT02).
// Hai bên chỉ dùng chung giao diện; mọi thứ quyết định quyền vẫn tách riêng theo `role`:
// - API riêng: nhân viên gọi /auth/staff/…, quản lý gọi /auth/manager/…;
// - cookie HttpOnly riêng do backend đặt: `sd_staff` và `sd_manager` (trang không giữ mật khẩu hay token);
// - backend kiểm tra vai trò tài khoản khớp với cổng đăng nhập, nên tài khoản nhân viên không vào được
//   cổng quản lý và ngược lại.
// Đã đăng nhập sẵn (XT03 / XT04 thành công) thì chuyển thẳng vào trong.

type Role = 'staff' | 'manager';

const ROLES: Record<
  Role,
  {
    sessionPath: string;
    loginPath: string;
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
    sessionPath: '/auth/staff/session',
    loginPath: '/auth/staff/sessions',
    idPrefix: 'sd-',
    headline: ['Mỗi bàn ăn,', 'một trải nghiệm tốt.'],
    lead: 'Mỗi nhân viên dùng tài khoản riêng · Chỉ làm việc qua mạng quán',
    chip: 'Dùng trong mạng quán',
    title: 'Đăng nhập nhân viên',
    sub: 'Sushi Dawn · Nhân viên',
    hint: 'Tài khoản do quản lý cấp',
  },
  manager: {
    sessionPath: '/auth/manager/session',
    loginPath: '/auth/manager/sessions',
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

// Backend chỉ cho tài khoản nhân viên dùng trong mạng quán (403 NETWORK_DENIED).
const isNetworkDenied = (error: unknown) =>
  error instanceof ApiError &&
  error.status === 403 &&
  (error.code === 'NETWORK_DENIED' || /mạng quán|mạng đã cấu hình/i.test(error.serverMessage ?? ''));

export function LoginForm({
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
    api('GET', r.sessionPath)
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
  }, [router, next, r.sessionPath, watchNetwork]);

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
      await api('POST', r.loginPath, { body: { username: name, password } });
      router.replace(next);
    } catch (e) {
      if (watchNetwork && isNetworkDenied(e)) setDenied(true);
      else setError(errorText(e));
      setPassword('');
      setSending(false);
    }
  };

  if (denied) return networkDenied;

  const userId = `${r.idPrefix}user`;
  const passId = `${r.idPrefix}pass`;

  return (
    <div className={styles.screen}>
      <div className={styles.layout}>
        <section className={styles.hero}>
          <div className={styles.brand}>
            <LogoMark size={40} />
            <span className={styles.words}>
              <span className={styles.name}>Sushi Dawn</span>
              <span className={styles.tag}>SUSHI BUFFET</span>
            </span>
          </div>
          <h1>
            {r.headline[0]}
            <br />
            {r.headline[1]}
          </h1>
          <p>{r.lead}</p>
          <span className={styles.chip}>
            <i aria-hidden="true" />
            {r.chip}
          </span>
        </section>

        <form className={styles.card} onSubmit={submit} noValidate aria-busy={checking || sending}>
          <h2>{r.title}</h2>
          <p className={styles.sub}>{r.sub}</p>

          <label className={styles.label} htmlFor={userId}>
            Tên đăng nhập
          </label>
          <input
            ref={userRef}
            id={userId}
            className={styles.input}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={80}
            disabled={checking}
            aria-describedby={`${userId}-hint`}
          />
          <p id={`${userId}-hint`} className={styles.hint}>
            {r.hint}
          </p>

          <label className={styles.label} htmlFor={passId}>
            Mật khẩu
          </label>
          <div className={styles.passWrap}>
            <input
              id={passId}
              className={styles.input}
              type={show ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              maxLength={256}
              disabled={checking}
            />
            <button
              type="button"
              className={styles.eye}
              onClick={() => setShow((v) => !v)}
              aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              aria-pressed={show}
            >
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {error ? (
            <>
              <p className={styles.error} role="alert">
                {error}
              </p>
              {r.help ? <p className={styles.help}>{r.help}</p> : null}
            </>
          ) : null}

          <div className={styles.rule} />
          <button type="submit" className="btn" disabled={checking || sending}>
            {sending ? (
              <span className="dots" aria-label="Đang đăng nhập">
                <span />
                <span />
                <span />
              </span>
            ) : (
              <>
                <ArrowRight size={18} aria-hidden="true" />
                Đăng nhập
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
