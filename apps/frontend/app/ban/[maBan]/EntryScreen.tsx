'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { TableBadge, TopBar } from '@/components/Brand';
import { Turnstile, type TurnstileStatus } from '@/components/Turnstile';
import { api, errorText, isApiError } from '@/lib/api';
import type { GuestSession } from '@/lib/guest-types';
import { keys, readLocal, writeLocal } from '@/lib/local';
import styles from './entry.module.css';

// Luồng vào bàn (thiết kế: Main.dc.html + khach-loi-vao-ban.dc.html):
// 1. Máy đã có phiên của đúng bàn này → vào thẳng thực đơn (quét lại QR không phải nhập lại).
// 2. CC02 kiểm tra QR: bàn đang mở → form tên + SĐT; chưa mở → chờ, tự kiểm tra lại mỗi 5 giây.
// 3. KH01 tạo phiên máy (cookie HttpOnly do backend đặt) → chuyển sang thực đơn.

type Phase = 'checking' | 'form' | 'not-open' | 'invalid' | 'blocked' | 'error' | 'done';
type Entry = { table: { code: string; label: string }; entryState: 'open' | 'not_open' };

const PHONE = /^0[0-9]{9}$/;
const cleanPhone = (value: string) => value.replace(/[\s.-]/g, '');

export function EntryScreen({ tableCode, tableKey }: { tableCode: string; tableKey: string }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('checking');
  const [checkError, setCheckError] = useState('');
  const [label, setLabel] = useState('');
  const [key, setKey] = useState(tableKey);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [touched, setTouched] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [tsStatus, setTsStatus] = useState<TurnstileStatus>('loading');
  const [tsReset, setTsReset] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [shake, setShake] = useState(0);

  const menuPath = `/ban/${encodeURIComponent(tableCode)}/thuc-don`;

  const checkEntry = useCallback(
    async (k: string, quiet = false) => {
      try {
        const entry = await api<Entry>(
          'GET',
          `/public/tables/${encodeURIComponent(tableCode)}/entry?k=${encodeURIComponent(k)}`,
        );
        setLabel(entry.table.label);
        setPhase(entry.entryState === 'open' ? 'form' : 'not-open');
      } catch (error) {
        if (isApiError(error, 404) || isApiError(error, 400)) setPhase('invalid');
        else if (!quiet) {
          setCheckError(errorText(error));
          setPhase('error');
        }
      }
    },
    [tableCode],
  );

  // Lần đầu mở trang
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Link "Vào lại bàn" không mang k thì dùng link QR đã lưu của đúng bàn này.
      let k = tableKey;
      const saved = readLocal<{ code: string; k: string }>(keys.lastQr);
      if (!k && saved?.code === tableCode) k = saved.k;
      if (!k) return setPhase('invalid');
      setKey(k);
      writeLocal(keys.lastQr, { code: tableCode, k });
      const guest = readLocal<{ name: string; phone: string }>(keys.guest);
      if (guest) {
        setName(guest.name ?? '');
        setPhone(guest.phone ?? '');
      }
      try {
        const session = await api<GuestSession>('GET', '/guest/current');
        if (!cancelled && session.table.code === tableCode) return router.replace(menuPath);
      } catch {
        /* chưa có phiên: bình thường */
      }
      if (!cancelled) await checkEntry(k);
    })();
    return () => {
      cancelled = true;
    };
  }, [tableCode, tableKey, router, menuPath, checkEntry]);

  // Bàn chưa mở: tự kiểm tra lại để khách không phải quét lại.
  useEffect(() => {
    if (phase !== 'not-open' || !key) return;
    const timer = window.setInterval(() => checkEntry(key, true), 5000);
    return () => window.clearInterval(timer);
  }, [phase, key, checkEntry]);

  const trimmedName = name.trim();
  const nameError = !trimmedName
    ? 'Nhập tên để nhân viên biết món nào của ai.'
    : [...trimmedName].length > 50
      ? 'Tên tối đa 50 ký tự.'
      : '';
  const phoneError = PHONE.test(cleanPhone(phone)) ? '' : 'Số điện thoại gồm 10 số, bắt đầu bằng 0.';

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setTouched(true);
    setFormError('');
    if (nameError || phoneError) {
      setFormError('Kiểm tra lại tên và số điện thoại nhé.');
      return setShake((n) => n + 1);
    }
    if (!token) return setFormError('Đợi xác minh xong rồi bấm lại nhé.');
    setSubmitting(true);
    try {
      await api('POST', '/guest/activations', {
        body: {
          tableCode,
          tableKey: key,
          guestName: trimmedName,
          phoneNumber: cleanPhone(phone),
          turnstileToken: token,
        },
      });
      writeLocal(keys.guest, { name: trimmedName, phone: cleanPhone(phone) });
      setPhase('done');
      window.setTimeout(() => router.replace(menuPath), 900);
    } catch (error) {
      setTsReset((n) => n + 1); // token đã dùng, lấy token mới
      if (isApiError(error, 429)) setPhase('blocked');
      else if (isApiError(error) && error.code === 'TABLE_NOT_OPEN') setPhase('not-open');
      else if (isApiError(error, 404)) setPhase('invalid');
      else {
        setFormError(errorText(error));
        setShake((n) => n + 1);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const ready = phase === 'form' && !submitting && tsStatus === 'verified';

  return (
    <div className={styles.screen}>
      <TopBar>
        <TableBadge code={tableCode} />
      </TopBar>

      {phase === 'checking' && (
        <div className={styles.center} role="status">
          <Spinner />
          <p className={styles.muted}>Đang kiểm tra bàn {tableCode}…</p>
        </div>
      )}

      {phase === 'form' && (
        <form className={styles.form} onSubmit={submit} noValidate>
          <div className={`${styles.intro} fade-up d1`}>
            <span className={styles.pill}>
              <span className={styles.pillDot} />
              {label || `Bàn ${tableCode}`} đang phục vụ
            </span>
            <h1 className={styles.title}>Chào bạn, mình gọi món nhé!</h1>
            <p className={styles.lead}>
              Nhập tên và số điện thoại để bắt đầu. Nhân viên dùng thông tin này để biết món nào của ai.
            </p>
          </div>

          <div className={`${styles.field} fade-up d2`}>
            <label htmlFor="ten">Tên của bạn</label>
            <input
              id="ten"
              className={`${styles.input} ${touched && nameError ? styles.bad : ''}`}
              type="text"
              autoComplete="given-name"
              maxLength={60}
              placeholder="Ví dụ: Lan"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setFormError('');
              }}
              aria-invalid={touched && !!nameError}
              aria-describedby="ten-loi"
            />
            {touched && nameError ? (
              <span id="ten-loi" className={styles.error}>
                {nameError}
              </span>
            ) : null}
          </div>

          <div className={`${styles.field} fade-up d3`}>
            <label htmlFor="sdt">Số điện thoại</label>
            <input
              id="sdt"
              className={`${styles.input} ${styles.phone} ${touched && phoneError ? styles.bad : ''}`}
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="Ví dụ: 0912 345 678"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setFormError('');
              }}
              aria-invalid={touched && !!phoneError}
              aria-describedby="sdt-goi-y"
            />
            <span id="sdt-goi-y" className={touched && phoneError ? styles.error : styles.hint}>
              {touched && phoneError ? phoneError : '10 số, bắt đầu bằng 0. Khách cùng bàn không thấy số của bạn.'}
            </span>
          </div>

          <div className={`${styles.verify} fade-up d4`} role="status" aria-live="polite">
            <div className={styles.verifyLeft}>
              {tsStatus === 'verified' ? <CheckBadge /> : tsStatus === 'loading' ? <Spinner small /> : <WarnBadge />}
              <span>
                {tsStatus === 'verified'
                  ? 'Đã xác minh bạn không phải robot'
                  : tsStatus === 'loading'
                    ? 'Đang xác minh trình duyệt…'
                    : tsStatus === 'expired'
                      ? 'Xác minh đã hết hạn'
                      : 'Chưa xác minh được'}
              </span>
            </div>
            {tsStatus === 'error' || tsStatus === 'expired' ? (
              <button type="button" className={styles.linkButton} onClick={() => setTsReset((n) => n + 1)}>
                Thử lại
              </button>
            ) : (
              <span className={styles.cf}>
                Cloudflare
                <br />
                Turnstile
              </span>
            )}
          </div>
          <Turnstile onToken={setToken} onStatus={setTsStatus} resetKey={tsReset} />
          {tsStatus === 'error' ? (
            <p className={styles.hint}>
              Kiểm tra mạng rồi bấm thử lại. Nếu đang dùng chế độ ẩn danh hoặc trình chặn quảng cáo, hãy tắt thử.
            </p>
          ) : null}

          <div className={styles.footer}>
            {formError ? (
              <p key={shake} className={`${styles.formError} ${styles.shake}`} role="alert">
                {formError}
              </p>
            ) : null}
            <button className="btn btn-block" type="submit" disabled={!ready}>
              {submitting ? (
                <span className="dots" aria-label="Đang vào bàn">
                  <span />
                  <span />
                  <span />
                </span>
              ) : (
                <>
                  Vào thực đơn <ArrowRight />
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {phase === 'done' && (
        <div className={styles.center} role="status">
          <svg className={styles.pop} width="96" height="96" viewBox="0 0 64 64" aria-hidden="true">
            <circle className={styles.ring} cx="32" cy="32" r="25" fill="none" stroke="#276446" strokeWidth="4" strokeLinecap="round" transform="rotate(-90 32 32)" />
            <path className={styles.check} d="M21 33l7.5 7.5L44 25" fill="none" stroke="#276446" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <h1 className={styles.title}>Xin chào, {trimmedName}!</h1>
          <p className={styles.muted}>Đang mở thực đơn bàn {tableCode}…</p>
          <Link href={menuPath} className="btn btn-ghost">
            Vào thực đơn ngay
          </Link>
        </div>
      )}

      {phase === 'not-open' && (
        <Notice
          tone="amber"
          badge="Bàn chưa mở"
          title={`Nhân viên sắp mở bàn ${tableCode} cho bạn`}
          text="Bàn mở xong, trang này tự chuyển sang bước nhập tên. Bạn không cần quét lại QR."
        >
          <p className={styles.waiting}>
            <Spinner small /> Đang chờ nhân viên mở bàn
          </p>
        </Notice>
      )}

      {phase === 'invalid' && (
        <Notice
          tone="red"
          badge="Mã QR không đúng"
          title="Không mở được bàn từ mã này"
          text="Mã QR có thể đã cũ hoặc bị chụp lại không đủ. Hãy quét mã QR dán trên bàn, hoặc nhờ nhân viên hỗ trợ."
        />
      )}

      {phase === 'blocked' && (
        <Notice
          tone="red"
          badge="Tạm khóa 15 phút"
          title="Đã thử sai quá nhiều lần"
          text={`Mạng bạn đang dùng tạm không vào được bàn ${tableCode}. Chuyển sang Wi-Fi của quán hoặc nhờ nhân viên hỗ trợ.`}
        />
      )}

      {phase === 'error' && (
        <Notice tone="red" badge="Chưa kết nối được" title="Mình chưa kiểm tra được bàn" text={checkError}>
          <button
            type="button"
            className="btn btn-block"
            onClick={() => {
              setPhase('checking');
              void checkEntry(key);
            }}
          >
            Thử lại
          </button>
        </Notice>
      )}
    </div>
  );
}

function Notice({
  tone,
  badge,
  title,
  text,
  children,
}: {
  tone: 'amber' | 'red';
  badge: string;
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={styles.notice}>
      <span className={`${styles.noticeBadge} ${tone === 'amber' ? styles.amber : styles.red} fade-up d1`}>{badge}</span>
      <h1 className={`${styles.title} fade-up d2`}>{title}</h1>
      <p className={`${styles.lead} fade-up d3`}>{text}</p>
      <div className="fade-up d4">{children}</div>
      <p className={`${styles.hint} fade-up d5`}>Cần gấp? Nhờ nhân viên gần bạn hỗ trợ.</p>
    </div>
  );
}

function Spinner({ small = false }: { small?: boolean }) {
  const size = small ? 20 : 32;
  return (
    <svg className={styles.spin} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="#e0e7de" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="#214c3d" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function CheckBadge() {
  return (
    <svg className={styles.pop} width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#276446" />
      <path className={styles.checkSmall} d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function WarnBadge() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#fcefeb" stroke="#ad3d36" />
      <path d="M12 7v6M12 16.5v.5" stroke="#ad3d36" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function ArrowRight() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M14 7l5 5-5 5" />
    </svg>
  );
}
