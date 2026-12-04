'use client';

import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { LogoMark } from '@/components/Brand';
import { api, errorText } from '@/lib/api';
import type { ManagerSessionInfo } from '@/lib/manager-types';
import styles from './login.module.css';

// M01/M02 · Đăng nhập quản lý (XT02). Phiên lưu ở cookie HttpOnly `sd_manager` do backend đặt,
// tách hẳn với phiên nhân viên; quản lý đăng nhập được từ ngoài quán. Trang không giữ mật khẩu
// hay token. Đã đăng nhập sẵn (XT04 thành công) thì chuyển thẳng vào trong.

export function ManagerLogin({ next }: { next: string }) {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const userRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    api<ManagerSessionInfo>('GET', '/auth/manager/session')
      .then(() => {
        if (!cancelled) router.replace(next);
      })
      .catch(() => {
        if (!cancelled) setChecking(false);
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
      await api<ManagerSessionInfo>('POST', '/auth/manager/sessions', {
        body: { username: name, password },
      });
      router.replace(next);
    } catch (e) {
      setError(errorText(e));
      setPassword('');
      setSending(false);
    }
  };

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
            Nắm tình hình quán,
            <br />ở bất cứ đâu.
          </h1>
          <p>Quản lý Sushi Dawn từ điện thoại hoặc máy tính · Báo cáo, thực đơn, chính sách, tài khoản</p>
          <span className={styles.chip}>
            <i aria-hidden="true" />
            Truy cập từ xa
          </span>
        </section>

        <form className={styles.card} onSubmit={submit} noValidate aria-busy={checking || sending}>
          <h2>Đăng nhập quản lý</h2>
          <p className={styles.sub}>Sushi Dawn · Quản lý</p>

          <label className={styles.label} htmlFor="sd-muser">
            Tên đăng nhập
          </label>
          <input
            ref={userRef}
            id="sd-muser"
            className={styles.input}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={80}
            disabled={checking}
            aria-describedby="sd-muser-hint"
          />
          <p id="sd-muser-hint" className={styles.hint}>
            Tài khoản do quán quản trị · không dùng tài khoản nhân viên
          </p>

          <label className={styles.label} htmlFor="sd-mpass">
            Mật khẩu
          </label>
          <div className={styles.passWrap}>
            <input
              id="sd-mpass"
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
              <p className={styles.help}>
                Tài khoản bị khóa? Liên hệ người quản trị tài khoản của quán. Tài khoản nhân viên không đăng
                nhập được ở đây.
              </p>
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
