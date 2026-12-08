'use client';

import { ArrowLeft, ArrowRight, Info, Minus, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { vnd } from '@/lib/format';
import type { PolicyRate, PublicRestaurant } from '@/lib/staff-types';
import { uuid } from '@/lib/uuid';
import { useStaff } from '../../../StaffProvider';
import ui from '@/components/noi-bo/ui.module.css';
import styles from './open.module.css';

// S04 · Mở lượt (NV03). Bắt buộc ghi riêng người lớn / trẻ em và chọn gói 60 hoặc 90 phút.
// Đồng hồ buffet chạy ngay khi xác nhận, không có nút tạm dừng. Giá tạm tính lấy từ gói đang
// áp dụng (CC01); số tiền cuối cùng do máy chủ tính theo chính sách chụp lúc mở.
// Mở xong chuyển sang chi tiết bàn (S41 "Đã mở B01").

type Promotion = {
  name?: string;
  startsAt?: string;
  endsAt?: string;
  minimumParticipants?: number | null;
  freeTicketCount?: number | null;
};

const MAX = 60;

export function OpenVisitScreen({ code }: { code: string }) {
  const router = useRouter();
  const { tables, tablesLoaded, csrf, refreshTables, notify } = useStaff();
  const table = tables.find((t) => t.code === code);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [minutes, setMinutes] = useState<60 | 90>(60);
  const [rates, setRates] = useState<PolicyRate[] | null>(null);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [rateError, setRateError] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  // Một key cho mỗi lần định mở; bấm lại sau lỗi mạng không tạo lượt thứ hai.
  const attemptKey = useRef(uuid());
  const opened = useRef(false);

  useEffect(() => {
    api<PublicRestaurant>('GET', '/public/restaurant')
      .then((data) => {
        setRates(data.packages);
        setPromotions((data.promotionTerms ?? []) as Promotion[]);
      })
      .catch(() => setRateError(true));
  }, []);

  // Đổi số khách/gói là một lần mở khác → key mới.
  useEffect(() => {
    attemptKey.current = uuid();
  }, [adults, children, minutes]);

  const back = (
    <Link href="/nhan-vien" className={ui.back}>
      <ArrowLeft size={16} aria-hidden="true" />
      Bàn ăn
    </Link>
  );

  if (!tablesLoaded) return <p className={styles.loading}>Đang tải bàn {code}…</p>;
  if (!table)
    return (
      <div className={ui.page}>
        {back}
        <div className={ui.box}>
          <h2>Không thấy bàn {code}</h2>
          <p className={ui.boxText}>Bàn có thể đã ngừng dùng. Quay lại danh sách để chọn bàn khác.</p>
        </div>
      </div>
    );
  if (table.state !== 'empty' && !opened.current)
    return (
      <div className={ui.page}>
        {back}
        <div className={ui.box}>
          <h2>Bàn {code} đang có lượt</h2>
          <p className={ui.boxText}>Mỗi bàn chỉ có một lượt mở. Xem bàn để tiếp tục phục vụ.</p>
          <p className={styles.actions}>
            <Link href={`/nhan-vien/ban/${encodeURIComponent(code)}`} className="btn">
              <ArrowRight size={18} aria-hidden="true" />
              Xem bàn {code}
            </Link>
          </p>
        </div>
      </div>
    );

  const price = (age: 'adult' | 'child') =>
    Number(
      rates?.find((r) => r.rateKind === 'package' && r.ageCategory === age && r.durationMinutes === minutes)
        ?.amountVnd ?? 0,
    );
  const adultPrice = price('adult');
  const childPrice = price('child');
  const total = adults + children;
  const gross = adults * adultPrice + children * childPrice;

  // Ưu đãi ngày lễ (nếu quản lý đặt): miễn N vé thấp nhất khi đủ số người tối thiểu.
  const nowMs = Date.now();
  const promo = promotions.find(
    (p) => p.startsAt && p.endsAt && Date.parse(p.startsAt) <= nowMs && nowMs < Date.parse(p.endsAt),
  );
  const promoApplies = !!promo && total >= (promo.minimumParticipants ?? 0) && total > 0;
  const freeCount = promoApplies ? Math.min(total, promo?.freeTicketCount ?? 1) : 0;
  const cheapest = [...Array(adults).fill(adultPrice), ...Array(children).fill(childPrice)]
    .sort((a, b) => a - b)
    .slice(0, freeCount)
    .reduce((s, v) => s + v, 0);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending) return;
    if (total < 1) return setError('Cần ít nhất 1 khách để mở lượt.');
    setSending(true);
    setError('');
    try {
      await api('POST', `/staff/tables/${table.id}/visits`, {
        body: {
          adultCount: adults,
          childCount: children,
          packageMinutes: minutes,
        },
        csrf,
        idempotencyKey: attemptKey.current,
      });
      opened.current = true;
      await refreshTables();
      notify(`Đã mở lượt ${code} · ${total} khách · gói ${minutes} phút.`);
      router.replace(`/nhan-vien/ban/${encodeURIComponent(code)}`);
    } catch (e) {
      setError(errorText(e));
      setSending(false);
    }
  };

  return (
    <div className={ui.page}>
      {back}
      <header className={`${ui.head} ${ui.headRow}`}>
        <div>
          <p className={ui.eyebrow}>PHỤC VỤ &amp; VẬN HÀNH</p>
          <h1>Mở lượt {code}</h1>
          <p className={ui.sub}>Đồng hồ buffet bắt đầu ngay khi xác nhận mở lượt</p>
        </div>
        <span className={`${ui.chip} ${ui.gray}`}>
          <i aria-hidden="true" />
          Bàn trống
        </span>
      </header>

      <p className={ui.note}>
        <Info size={17} aria-hidden="true" />
        Chính sách lúc mở lượt được giữ cho lượt này. Khách quét mã QR dán trên bàn để gọi món; số máy tham
        gia không dùng để tính số vé.
      </p>

      <form className={styles.layout} onSubmit={submit} noValidate>
        <section className={`${ui.box} ${styles.form}`}>
          <Counter
            id="sd-adults"
            label="Người lớn"
            hint={adultPrice ? `${vnd(adultPrice)} / người · Từ 12 tuổi` : 'Từ 12 tuổi'}
            value={adults}
            onChange={setAdults}
          />
          <Counter
            id="sd-children"
            label="Trẻ em"
            hint={childPrice ? `${vnd(childPrice)} / người · Dưới 12 tuổi` : 'Dưới 12 tuổi'}
            value={children}
            onChange={setChildren}
          />

          <fieldset className={styles.packages}>
            <legend>Gói buffet</legend>
            <div className={styles.packageRow}>
              {([60, 90] as const).map((m) => (
                <label key={m} className={minutes === m ? styles.packageOn : styles.package}>
                  <input
                    type="radio"
                    name="package"
                    value={m}
                    checked={minutes === m}
                    onChange={() => setMinutes(m)}
                    className="sr-only"
                  />
                  <strong>{m} phút</strong>
                  <small className="num">
                    {rates
                      ? vnd(
                          rates.find(
                            (r) =>
                              r.rateKind === 'package' &&
                              r.ageCategory === 'adult' &&
                              r.durationMinutes === m,
                          )?.amountVnd ?? 0,
                        ) + ' / người lớn'
                      : '…'}
                  </small>
                </label>
              ))}
            </div>
            <p className={styles.hint}>
              Cả bàn dùng chung một hạn gọi món. Có thể nâng 60 → 90 phút trước khi hết giờ.
            </p>
          </fieldset>
        </section>

        <aside className={`${ui.box} ${styles.summary}`} aria-live="polite">
          <h2>Tạm tính dự kiến</h2>
          {rateError ? (
            <p className={ui.boxText}>Chưa tải được bảng giá. Máy chủ vẫn tính đúng khi mở lượt.</p>
          ) : null}
          <dl>
            <div>
              <dt>{adults} vé người lớn</dt>
              <dd className="num">{vnd(adults * adultPrice)}</dd>
            </div>
            <div>
              <dt>{children} vé trẻ em</dt>
              <dd className="num">{vnd(children * childPrice)}</dd>
            </div>
            {freeCount ? (
              <div>
                <dt>
                  {promo?.name ?? 'Ưu đãi ngày lễ'} · miễn {freeCount} vé thấp nhất
                </dt>
                <dd className="num">−{vnd(cheapest)}</dd>
              </div>
            ) : null}
            <div className={styles.total}>
              <dt>Tổng dự kiến · {total} khách</dt>
              <dd className="num">{vnd(gross - cheapest)}</dd>
            </div>
          </dl>
          <p className={styles.hint}>Tiền vé cộng vào bill và thu cuối lượt.</p>
        </aside>

        <div className={styles.footer}>
          {error ? (
            <p className={ui.error} role="alert">
              {error}
            </p>
          ) : null}
          <div className={styles.actions}>
            <button type="submit" className="btn" disabled={sending || total < 1}>
              {sending ? (
                <span className="dots" aria-label="Đang mở lượt">
                  <span />
                  <span />
                  <span />
                </span>
              ) : (
                <>
                  <ArrowRight size={18} aria-hidden="true" />
                  Mở lượt {code}
                </>
              )}
            </button>
            <Link href="/nhan-vien" className="btn btn-ghost">
              Hủy
            </Link>
            {total < 1 ? <span className={styles.why}>Cần ít nhất 1 khách để mở lượt.</span> : null}
          </div>
        </div>
      </form>
    </div>
  );
}

function Counter({
  id,
  label,
  hint,
  value,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  value: number;
  onChange: (n: number) => void;
}) {
  const set = (n: number) => onChange(Math.max(0, Math.min(MAX, Number.isFinite(n) ? Math.trunc(n) : 0)));
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.counter}>
        <button
          type="button"
          onClick={() => set(value - 1)}
          disabled={value <= 0}
          aria-label={`Bớt 1 ${label.toLowerCase()}`}
        >
          <Minus size={18} />
        </button>
        <input
          id={id}
          className="num"
          inputMode="numeric"
          value={value}
          onChange={(e) => set(Number(e.target.value.replace(/\D/g, '') || 0))}
          onFocus={(e) => e.target.select()}
          aria-describedby={`${id}-hint`}
        />
        <button
          type="button"
          onClick={() => set(value + 1)}
          disabled={value >= MAX}
          aria-label={`Thêm 1 ${label.toLowerCase()}`}
        >
          <Plus size={18} />
        </button>
      </div>
      <p id={`${id}-hint`} className={styles.hint}>
        {hint}
      </p>
    </div>
  );
}
