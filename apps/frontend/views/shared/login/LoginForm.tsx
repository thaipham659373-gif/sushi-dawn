'use client';

import { Role, useLoginForm } from '@/controllers/shared/use-login-form';
import { LogoMark } from '@/views/shared/Brand';
import styles from '@/views/shared/login/login.module.css';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { type ReactNode } from 'react';

// Màn đăng nhập dùng chung cho nhân viên (S01 · XT01) và quản lý (M01/M02 · XT02).
// Hai bên chỉ dùng chung giao diện; mọi thứ quyết định quyền vẫn tách riêng theo `role`:
// - API riêng: nhân viên gọi /auth/staff/…, quản lý gọi /auth/manager/…;
// - cookie HttpOnly riêng do backend đặt: `sd_staff` và `sd_manager` (trang không giữ mật khẩu hay token);
// - backend kiểm tra vai trò tài khoản khớp với cổng đăng nhập, nên tài khoản nhân viên không vào được
//   cổng quản lý và ngược lại.
// Đã đăng nhập sẵn (XT03 / XT04 thành công) thì chuyển thẳng vào trong.
// Backend chỉ cho tài khoản nhân viên dùng trong mạng quán (403 NETWORK_DENIED).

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
  const {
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
  } = useLoginForm({ role, next, networkDenied });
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
