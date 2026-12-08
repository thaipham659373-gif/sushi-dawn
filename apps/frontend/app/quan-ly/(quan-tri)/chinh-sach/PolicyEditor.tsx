'use client';

import { ArrowLeft, CalendarPlus, Copy, Info, Save, Send, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { vnd } from '@/lib/format';
import { uuid } from '@/lib/uuid';
import type { Page, Policy, PolicyDetail } from '@/lib/manager-types';
import { useManager } from '../ManagerProvider';
import { useManagerCommand } from '../use-manager-command';
import ui from '@/components/noi-bo/ui.module.css';
import styles from './editor.module.css';
import {
  childAmount,
  classify,
  dateTime,
  type Detail,
  fromLocalInput,
  newVersionCode,
  RATE_KEYS,
  rateOf,
  ratesBody,
  shortCode,
  STATE_LABEL,
  toLocalInput,
} from './policy-data';
import { RateCards } from './RateCards';

// M19 · Soạn phiên bản chính sách (bản nháp): giá người lớn 4 mức, tuổi & mức giảm trẻ em (giá trẻ em tự
// tính = người lớn × tỷ lệ trả), đợt ưu đãi ngày lễ (M21). Lưu = QL23 gửi trọn cấu hình kèm If-Match.
// M20 · Xem lại & công bố: so với bản đang áp dụng, chọn áp dụng ngay hoặc hẹn giờ → QL24.
// Bản đã công bố: chỉ xem, có thể sao chép thành bản nháp mới.

type Promo = { key: string; name: string; start: string; end: string };
type Form = {
  name: string;
  adult: Record<string, string>;
  childUnderAge: string;
  discount: string;
  promos: Promo[];
};

const rateKey = (kind: string, minutes: number) => `${kind}:${minutes}`;
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 15);
const money = new Intl.NumberFormat('vi-VN');
const show = (v: string) => (v ? money.format(Number(v)) : '');

function formFrom(p: Detail): Form {
  return {
    name: p.name,
    adult: Object.fromEntries(
      RATE_KEYS.map((k) => [rateKey(k.kind, k.minutes), rateOf(p.rates, k.kind, k.minutes, 'adult') ?? '']),
    ),
    childUnderAge: String(p.childUnderAge),
    discount: String(100 - p.childPayPercent),
    promos: p.promotions.map((x) => ({
      key: x.id,
      name: x.name,
      start: toLocalInput(x.startsAt),
      end: toLocalInput(x.endsAt),
    })),
  };
}

export function PolicyEditor({ policyId }: { policyId: string }) {
  const router = useRouter();
  const { handleAuthError, notify } = useManager();
  const { run, busy } = useManagerCommand();
  const [detail, setDetail] = useState<PolicyDetail | null>(null);
  const [list, setList] = useState<Policy[]>([]);
  const [current, setCurrent] = useState<Detail | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [laterAt, setLaterAt] = useState('');

  const load = useCallback(async () => {
    const [d, l] = await Promise.all([
      api<PolicyDetail>('GET', `/manager/policies/${policyId}`),
      api<Page<Policy>>('GET', '/manager/policies?limit=100'),
    ]);
    setDetail(d);
    setList(l.items);
    const { currentId } = classify(l.items);
    setCurrent(
      currentId && currentId !== d.policy.id
        ? (await api<PolicyDetail>('GET', `/manager/policies/${currentId}`)).policy
        : currentId === d.policy.id
          ? d.policy
          : null,
    );
    return d;
  }, [policyId]);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((d) => !cancelled && setForm(formFrom(d.policy)))
      .catch((e) => {
        if (!cancelled && !handleAuthError(e)) setLoadError(errorText(e));
      });
    return () => {
      cancelled = true;
    };
  }, [load, handleAuthError]);

  const policy = detail?.policy;
  const isDraft = policy?.status === 'draft';
  const st = policy ? classify(list).state(policy) : null;

  // ---- Kiểm tra + dựng thân QL23 từ form
  const check = useMemo(() => {
    if (!form) return null;
    const errors: string[] = [];
    const field: Record<string, string> = {};
    const age = Number(form.childUnderAge);
    const discount = Number(form.discount);
    if (!form.name.trim()) field.name = 'Nhập tên phiên bản.';
    if (form.childUnderAge === '' || !Number.isInteger(age) || age < 0 || age > 17)
      field.age = 'Tuổi trẻ em từ 0 đến 17.';
    if (form.discount === '' || !Number.isInteger(discount) || discount < 0 || discount > 100)
      field.discount = 'Mức giảm từ 0 đến 100%.';
    const pay = 100 - (Number.isInteger(discount) ? discount : 0);
    const rates: { kind: string; minutes: number; age: string; amount: string }[] = [];
    const childPreview: Record<string, string | null> = {};
    for (const k of RATE_KEYS) {
      const key = rateKey(k.kind, k.minutes);
      const adult = form.adult[key] ?? '';
      if (!adult || BigInt(adult) <= 0n) {
        field[key] = 'Nhập giá lớn hơn 0.';
        childPreview[key] = null;
        continue;
      }
      const child = field.discount ? null : childAmount(adult, pay);
      childPreview[key] = child;
      if (!field.discount && child === null)
        field[key] = `Giá × ${pay}% không ra số đồng tròn. Dùng giá chia hết cho 100.`;
      rates.push({ kind: k.kind, minutes: k.minutes, age: 'adult', amount: adult });
      if (child !== null) rates.push({ kind: k.kind, minutes: k.minutes, age: 'child', amount: child });
    }
    const promotions = form.promos.map((p, i) => {
      const startsAt = fromLocalInput(p.start);
      const endsAt = fromLocalInput(p.end);
      if (!p.name.trim()) field['promo-name-' + i] = 'Nhập tên đợt.';
      if (!startsAt || !endsAt) field['promo-time-' + i] = 'Chọn đủ thời gian bắt đầu và kết thúc.';
      else if (Date.parse(endsAt) <= Date.parse(startsAt))
        field['promo-time-' + i] = 'Kết thúc phải sau bắt đầu.';
      return { name: p.name.trim(), startsAt, endsAt };
    });
    for (const v of Object.values(field)) if (!errors.includes(v)) errors.push(v);
    return {
      field,
      errors,
      childPreview,
      body: { name: form.name.trim(), childUnderAge: age, childPayPercent: pay, rates, promotions },
    };
  }, [form]);

  const savedBody = useMemo(
    () =>
      policy
        ? JSON.stringify({
            name: policy.name,
            childUnderAge: policy.childUnderAge,
            childPayPercent: policy.childPayPercent,
            rates: ratesBody(policy.rates)
              .slice()
              .sort((a, b) => `${a.kind}${a.minutes}${a.age}`.localeCompare(`${b.kind}${b.minutes}${b.age}`)),
            promotions: policy.promotions.map((p) => ({
              name: p.name,
              startsAt: new Date(p.startsAt).toISOString(),
              endsAt: new Date(p.endsAt).toISOString(),
            })),
          })
        : '',
    [policy],
  );
  const formBody = check
    ? JSON.stringify({
        ...check.body,
        rates: check.body.rates
          .slice()
          .sort((a, b) => `${a.kind}${a.minutes}${a.age}`.localeCompare(`${b.kind}${b.minutes}${b.age}`)),
      })
    : '';
  const dirty = isDraft && formBody !== savedBody;

  const set = (patch: Partial<Form>) => {
    setForm((f) => (f ? { ...f, ...patch } : f));
    setError('');
    setReviewing(false);
  };

  /** QL23: lưu trọn cấu hình nháp. Trả true nếu đã lưu (hoặc không có gì để lưu). */
  const save = async (): Promise<boolean> => {
    setTried(true);
    setError('');
    if (!check || !detail || check.errors.length) return false;
    if (!dirty) return true;
    const result = await run('save', 'PATCH', `/manager/policies/${policyId}`, check.body, {
      'If-Match': detail.etag,
    });
    if (result.error !== undefined) {
      if (result.status === 412 || result.status === 428) {
        const fresh = await load().catch(() => null);
        if (fresh) setForm(formFrom(fresh.policy));
        setError('Bản nháp vừa được sửa ở nơi khác. Đã tải lại bản mới nhất, kiểm tra rồi lưu lại.');
      } else setError(result.error);
      return false;
    }
    const fresh = await load().catch(() => null);
    if (fresh) setForm(formFrom(fresh.policy));
    notify('Đã lưu bản nháp.');
    return true;
  };

  const openReview = async () => {
    if (await save()) {
      setReviewing(true);
      setWhen('now');
      setLaterAt('');
      window.setTimeout(() => document.getElementById('xem-lai')?.scrollIntoView({ behavior: 'smooth' }), 50);
    }
  };

  const laterIso = fromLocalInput(laterAt);
  const laterProblem =
    when === 'later'
      ? !laterIso
        ? 'Chọn ngày giờ bắt đầu áp dụng.'
        : Date.parse(laterIso) <= Date.now()
          ? 'Thời điểm hẹn phải sau bây giờ.'
          : ''
      : '';

  const publish = async () => {
    if (!detail || laterProblem || busy) return;
    const effectiveAt = when === 'now' ? new Date().toISOString() : laterIso;
    const result = await run(
      'publish',
      'POST',
      `/manager/policies/${policyId}/publish`,
      { effectiveAt },
      {
        'If-Match': detail.etag,
      },
    );
    if (result.error !== undefined) {
      if (result.status === 412 || result.status === 428) {
        await load().catch(() => null);
        setReviewing(false);
        return setError('Bản nháp vừa được sửa ở nơi khác. Đã tải lại, kiểm tra rồi công bố lại.');
      }
      return setError(result.error);
    }
    router.push('/quan-ly/chinh-sach?cong-bo=' + policyId);
  };

  const copyToDraft = async () => {
    if (!policy) return;
    const result = await run<Policy>('copy', 'POST', '/manager/policies', {
      versionCode: newVersionCode(),
      name: `${policy.name} (bản sao)`,
      effectiveAt: new Date().toISOString(),
      childUnderAge: policy.childUnderAge,
      childPayPercent: policy.childPayPercent,
      rates: ratesBody(policy.rates),
      promotions: policy.promotions.map((p) => ({ name: p.name, startsAt: p.startsAt, endsAt: p.endsAt })),
    });
    if (result.error !== undefined) return notify(result.error, 'error');
    router.push(`/quan-ly/chinh-sach/${result.data.id}`);
  };

  const back = (
    <Link href="/quan-ly/chinh-sach" className={styles.back}>
      <ArrowLeft size={16} aria-hidden="true" />
      Gói & chính sách
    </Link>
  );

  if (loadError)
    return (
      <div className={ui.page}>
        {back}
        <p className={ui.error} role="alert">
          {loadError}
        </p>
      </div>
    );
  if (!policy || !form || !check)
    return (
      <div className={ui.page}>
        {back}
        <p className={ui.boxText}>Đang tải…</p>
      </div>
    );

  const f = check.field;
  const showErr = (key: string) => (tried && f[key] ? f[key] : '');

  // ---------- Bản đã công bố: chỉ xem ----------
  if (!isDraft)
    return (
      <div className={ui.page}>
        {back}
        <header className={ui.head}>
          <p className={ui.eyebrow}>PHIÊN BẢN CHÍNH SÁCH</p>
          <div className={ui.headRow}>
            <div>
              <h1>{policy.name}</h1>
              <p className={ui.sub}>
                {shortCode(policy.versionCode)} · Hiệu lực từ {dateTime(policy.effectiveAt)}
                {policy.publishedAt ? ` · Công bố ${dateTime(policy.publishedAt)}` : ''}
              </p>
            </div>
            {st ? (
              <span
                className={`${ui.chip} ${st === 'current' ? ui.green : st === 'scheduled' ? ui.blue : ui.gray}`}
              >
                {STATE_LABEL[st]}
              </span>
            ) : null}
          </div>
        </header>
        <p className={ui.note}>
          <Info size={18} aria-hidden="true" />
          Bản đã công bố không sửa được để giữ đúng bill các lượt đã dùng. Muốn đổi giá thì sao chép thành bản
          nháp mới rồi công bố.
        </p>
        <RateCards policy={policy} />
        <div className={styles.buttons}>
          <button type="button" className="btn" onClick={() => void copyToDraft()} disabled={!!busy}>
            <Copy size={17} aria-hidden="true" />
            {busy === 'copy' ? 'Đang tạo…' : 'Sao chép thành bản nháp mới'}
          </button>
        </div>
      </div>
    );

  // ---------- Bản nháp: soạn + công bố ----------
  const pay = 100 - Number(form.discount || 0);
  const compareRows = RATE_KEYS.map((k) => {
    const key = rateKey(k.kind, k.minutes);
    const cur = current
      ? `${vnd(rateOf(current.rates, k.kind, k.minutes, 'adult') ?? 0)} / ${vnd(rateOf(current.rates, k.kind, k.minutes, 'child') ?? 0)}`
      : '—';
    const next = `${vnd(form.adult[key] || 0)} / ${vnd(check.childPreview[key] ?? 0)}`;
    return { label: `${k.label} · lớn / trẻ`, cur, next, changed: cur !== next };
  });
  const childRow = {
    cur: current ? `Dưới ${current.childUnderAge} · giảm ${100 - current.childPayPercent}%` : '—',
    next: `Dưới ${form.childUnderAge} · giảm ${form.discount}%`,
  };

  return (
    <div className={ui.page}>
      {back}
      <header className={ui.head}>
        <p className={ui.eyebrow}>PHIÊN BẢN CHÍNH SÁCH</p>
        <div className={ui.headRow}>
          <div>
            <h1>Soạn phiên bản chính sách</h1>
            <p className={ui.sub}>Bản nháp · Chưa áp dụng vào lượt nào</p>
          </div>
          <span className={`${ui.chip} ${ui.amber}`}>
            <i aria-hidden="true" />
            {dirty ? 'Bản nháp · chưa lưu' : 'Bản nháp'}
          </span>
        </div>
      </header>

      <div className={styles.columns}>
        <form
          className={styles.main}
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          noValidate
        >
          {tried && check.errors.length ? (
            <p className={ui.error} role="alert">
              Chưa lưu được: {check.errors.slice(0, 3).join(' ')}
              {check.errors.length > 3 ? ' …' : ''}
            </p>
          ) : null}

          <section className={ui.box}>
            <h2>Tên phiên bản</h2>
            <div className={styles.field}>
              <label htmlFor="pol-name" className={styles.srOnly}>
                Tên phiên bản
              </label>
              <input
                id="pol-name"
                value={form.name}
                onChange={(e) => set({ name: e.target.value })}
                maxLength={500}
                aria-invalid={!!showErr('name') || undefined}
              />
              <small className={showErr('name') ? styles.bad : undefined}>
                {showErr('name') || `Mã ${shortCode(policy.versionCode)} · Ví dụ: Bảng giá 2027, Giá Tết`}
              </small>
            </div>
          </section>

          <section className={ui.box}>
            <h2>Giá người lớn</h2>
            <p className={ui.boxText}>Giá theo người. Giá trẻ em tự tính theo mức giảm bên dưới.</p>
            <div className={styles.priceGrid}>
              {RATE_KEYS.map((k) => {
                const key = rateKey(k.kind, k.minutes);
                const child = check.childPreview[key];
                return (
                  <div key={key} className={styles.field}>
                    <label htmlFor={'pol-' + key}>{k.label}</label>
                    <div className={styles.money}>
                      <input
                        id={'pol-' + key}
                        className="num"
                        value={show(form.adult[key] ?? '')}
                        onChange={(e) => set({ adult: { ...form.adult, [key]: digits(e.target.value) } })}
                        inputMode="numeric"
                        aria-invalid={!!showErr(key) || undefined}
                      />
                      <span>đ</span>
                    </div>
                    <small className={showErr(key) ? styles.bad : undefined}>
                      {showErr(key) || (child ? `Trẻ em ${vnd(child)}` : 'Trẻ em —')}
                    </small>
                  </div>
                );
              })}
            </div>
          </section>

          <section className={ui.box}>
            <h2>Trẻ em</h2>
            <div className={styles.pair}>
              <div className={styles.field}>
                <label htmlFor="pol-age">Trẻ em dưới (tuổi)</label>
                <input
                  id="pol-age"
                  className="num"
                  value={form.childUnderAge}
                  onChange={(e) => set({ childUnderAge: e.target.value.replace(/\D/g, '').slice(0, 2) })}
                  inputMode="numeric"
                  aria-invalid={!!showErr('age') || undefined}
                />
                <small className={showErr('age') ? styles.bad : undefined}>
                  {showErr('age') || `Đủ ${form.childUnderAge || '…'} tuổi trả giá người lớn.`}
                </small>
              </div>
              <div className={styles.field}>
                <label htmlFor="pol-discount">Giảm giá trẻ em (%)</label>
                <input
                  id="pol-discount"
                  className="num"
                  value={form.discount}
                  onChange={(e) => set({ discount: e.target.value.replace(/\D/g, '').slice(0, 3) })}
                  inputMode="numeric"
                  aria-invalid={!!showErr('discount') || undefined}
                />
                <small className={showErr('discount') ? styles.bad : undefined}>
                  {showErr('discount') ||
                    `Trẻ em trả ${Number.isFinite(pay) ? pay : '…'}% giá người lớn. Không có nhóm miễn vé theo tuổi.`}
                </small>
              </div>
            </div>
          </section>

          <section className={ui.box}>
            <div className={styles.sectionHead}>
              <div>
                <h2>Ưu đãi ngày lễ</h2>
                <p className={ui.boxText}>
                  Trong đợt: từ 4 người đã tham gia trong lượt, miễn đúng 1 vé thấp nhất. Xét theo giờ mở
                  lượt.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() =>
                  set({
                    promos: [...form.promos, { key: uuid(), name: '', start: '', end: '' }],
                  })
                }
              >
                <CalendarPlus size={17} aria-hidden="true" />
                Thêm đợt
              </button>
            </div>
            {!form.promos.length ? (
              <p className={styles.none}>Chưa có đợt ưu đãi nào trong bản này.</p>
            ) : null}
            {form.promos.map((p, i) => (
              <div key={p.key} className={styles.promo}>
                <div className={styles.field}>
                  <label htmlFor={'promo-name-' + i}>Tên đợt</label>
                  <input
                    id={'promo-name-' + i}
                    value={p.name}
                    placeholder="Ví dụ: Tết Dương lịch"
                    onChange={(e) =>
                      set({
                        promos: form.promos.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                      })
                    }
                    maxLength={500}
                    aria-invalid={!!showErr('promo-name-' + i) || undefined}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor={'promo-start-' + i}>Bắt đầu</label>
                  <input
                    id={'promo-start-' + i}
                    type="datetime-local"
                    value={p.start}
                    onChange={(e) =>
                      set({
                        promos: form.promos.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)),
                      })
                    }
                    aria-invalid={!!showErr('promo-time-' + i) || undefined}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor={'promo-end-' + i}>Kết thúc</label>
                  <input
                    id={'promo-end-' + i}
                    type="datetime-local"
                    value={p.end}
                    onChange={(e) =>
                      set({
                        promos: form.promos.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)),
                      })
                    }
                    aria-invalid={!!showErr('promo-time-' + i) || undefined}
                  />
                </div>
                <button
                  type="button"
                  className={styles.remove}
                  onClick={() => set({ promos: form.promos.filter((_, j) => j !== i) })}
                  aria-label={`Xóa đợt ${p.name || i + 1}`}
                >
                  <Trash2 size={17} />
                </button>
                {showErr('promo-name-' + i) || showErr('promo-time-' + i) ? (
                  <small className={`${styles.bad} ${styles.promoError}`}>
                    {showErr('promo-name-' + i) || showErr('promo-time-' + i)}
                  </small>
                ) : null}
              </div>
            ))}
            <p className={styles.small}>
              Các đợt chồng nhau không cộng thêm vé miễn. Phí gia hạn của người được miễn vé vẫn thu.
            </p>
          </section>

          {error ? (
            <p className={ui.error} role="alert">
              {error}
            </p>
          ) : null}

          <div className={styles.buttons}>
            <button type="submit" className="btn btn-ghost" disabled={!!busy || !dirty}>
              <Save size={17} aria-hidden="true" />
              {busy === 'save' ? 'Đang lưu…' : dirty ? 'Lưu bản nháp' : 'Đã lưu'}
            </button>
            <button type="button" className="btn" onClick={() => void openReview()} disabled={!!busy}>
              <Send size={17} aria-hidden="true" />
              Xem lại & công bố
            </button>
          </div>
        </form>

        <aside className={styles.side}>
          <section className={ui.box}>
            <h2>Giá trẻ em tự tính</h2>
            <dl className={styles.rows}>
              {RATE_KEYS.map((k) => {
                const v = check.childPreview[rateKey(k.kind, k.minutes)];
                return (
                  <div key={k.label}>
                    <dt>{k.label}</dt>
                    <dd className="num">{v ? vnd(v) : '—'}</dd>
                  </div>
                );
              })}
            </dl>
          </section>
          <section className={ui.box}>
            <h2>Quy tắc giữ nguyên</h2>
            <ul className={styles.rules}>
              <li>Nâng 60 → 90: trước hết giờ và chưa gia hạn; giữ giờ mở.</li>
              <li>Gia hạn khi chưa hết giờ cộng vào hạn cũ; đã hết giờ thì tính từ lúc xác nhận.</li>
              <li>Chỉ lượt mở sau thời điểm công bố mới dùng bảng giá này.</li>
              <li>Nhân viên áp dụng nâng / gia hạn; quản lý chỉ cấu hình mức phí.</li>
            </ul>
          </section>
        </aside>
      </div>

      {reviewing && !dirty ? (
        <section id="xem-lai" className={`${ui.box} ${styles.review}`} aria-label="Xem lại trước khi công bố">
          <h2>Công bố chính sách mới?</h2>
          <p className={styles.warn}>
            Chính sách mới chỉ áp dụng cho các lượt mở sau thời điểm công bố. Lượt đang phục vụ không bị đổi
            giá.
          </p>
          <div className={styles.compare}>
            <div className={`${styles.cmpRow} ${styles.cmpHead}`}>
              <span>Khoản</span>
              <span>Đang áp dụng</span>
              <span>Bản chuẩn bị công bố</span>
            </div>
            {compareRows.map((r) => (
              <div key={r.label} className={`${styles.cmpRow} ${r.changed ? styles.cmpChanged : ''}`}>
                <span>{r.label}</span>
                <span className="num">{r.cur}</span>
                <span className="num">{r.next}</span>
              </div>
            ))}
            <div className={`${styles.cmpRow} ${childRow.cur !== childRow.next ? styles.cmpChanged : ''}`}>
              <span>Trẻ em</span>
              <span>{childRow.cur}</span>
              <span>{childRow.next}</span>
            </div>
            <div className={styles.cmpRow}>
              <span>Ưu đãi ngày lễ</span>
              <span>{current ? `${current.promotions.length} đợt` : '—'}</span>
              <span>{form.promos.length} đợt</span>
            </div>
          </div>

          <fieldset className={styles.when}>
            <legend>Bắt đầu áp dụng</legend>
            <label className={styles.radio}>
              <input type="radio" name="when" checked={when === 'now'} onChange={() => setWhen('now')} />
              Ngay khi công bố
            </label>
            <label className={styles.radio}>
              <input type="radio" name="when" checked={when === 'later'} onChange={() => setWhen('later')} />
              Hẹn giờ
            </label>
            {when === 'later' ? (
              <div className={styles.field}>
                <label htmlFor="pol-later">Áp dụng cho lượt mở từ</label>
                <input
                  id="pol-later"
                  type="datetime-local"
                  value={laterAt}
                  min={toLocalInput(new Date().toISOString())}
                  onChange={(e) => setLaterAt(e.target.value)}
                  aria-invalid={!!laterProblem || undefined}
                />
                {laterProblem ? <small className={styles.bad}>{laterProblem}</small> : null}
              </div>
            ) : null}
          </fieldset>

          <ul className={styles.scope}>
            <li>Bill cũ: giữ nguyên.</li>
            <li>Lượt đang phục vụ: giữ chính sách lúc mở.</li>
            <li>Bản đã công bố không sửa được nữa; muốn đổi thì tạo bản mới.</li>
          </ul>

          <div className={styles.buttons}>
            <button
              type="button"
              className="btn"
              onClick={() => void publish()}
              disabled={!!busy || !!laterProblem}
            >
              <Send size={17} aria-hidden="true" />
              {busy === 'publish' ? 'Đang công bố…' : 'Công bố cho lượt mới'}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setReviewing(false)}
              disabled={!!busy}
            >
              Quay lại sửa
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
