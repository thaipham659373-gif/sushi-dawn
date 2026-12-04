'use client';

import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { LogoMark } from '@/components/Brand';
import { ApiError, api, errorText } from '@/lib/api';
import type { StaffSessionInfo } from '@/lib/staff-types';
import { NetworkDenied } from '../NetworkDenied';
import styles from './login.module.css';

// S01 · Đăng nhập nhân viên (XT01). Phiên lưu ở cookie HttpOnly `sd_staff` do backend đặt;
// trang không giữ mật khẩu hay token. Đã đăng nhập sẵn (XT03 thành công) thì chuyển thẳng vào trong.

const isNetworkDenied = (error: unknown) =>
  error instanceof ApiError &&
  error.status === 403 &&
  (error.code === 'NETWORK_DENIED' || /mạng quán|mạng đã cấu hình/i.test(error.serverMessage ?? ''));

export function LoginScreen({ next }: { next: string }) {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [denied, setDenied] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const userRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    api<StaffSessionInfo>('GET', '/auth/staff/session')
      .then(() => {
        if (!cancelled) router.replace(next);
      })
      .catch((e) => {
        if (cancelled) return;
        if (isNetworkDenied(e)) setDenied(true);
        setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router, next]);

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
      await api<StaffSessionInfo>('POST', '/auth/staff/sessions', {
        body: { username: name, password },
      });
      router.replace(next);
    } catch (e) {
      if (isNetworkDenied(e)) setDenied(true);
      else setError(errorText(e));
      setPassword('');
      setSending(false);
    }
  };

  if (denied) return <NetworkDenied />;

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
            Mỗi bàn ăn,
            <br />
            một trải nghiệm tốt.
          </h1>
          <p>Mỗi nhân viên dùng tài khoản riêng · Chỉ làm việc qua mạng quán</p>
          <span className={styles.chip}>
            <i aria-hidden="true" />
            Dùng trong mạng quán
          </span>
        </section>

        <form className={styles.card} onSubmit={submit} noValidate aria-busy={checking || sending}>
          <h2>Đăng nhập nhân viên</h2>
          <p className={styles.sub}>Sushi Dawn · Nhân viên</p>

          <label className={styles.label} htmlFor="sd-user">
            Tên đăng nhập
          </label>
          <input
            ref={userRef}
            id="sd-user"
            className={styles.input}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={80}
            disabled={checking}
            aria-describedby="sd-user-hint"
          />
          <p id="sd-user-hint" className={styles.hint}>
            Tài khoản do quản lý cấp
          </p>

          <label className={styles.label} htmlFor="sd-pass">
            Mật khẩu
          </label>
          <div className={styles.passWrap}>
            <input
              id="sd-pass"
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
            <p className={styles.error} role="alert">
              {error}
            </p>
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
