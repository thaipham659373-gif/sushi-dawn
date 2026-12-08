'use client';

import { CalendarClock, FilePlus2, Info, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import type { Page, Policy, PolicyDetail } from '@/lib/manager-types';
import { useManager } from '../ManagerProvider';
import { useManagerCommand } from '../use-manager-command';
import ui from '@/components/noi-bo/ui.module.css';
import {
  classify,
  dateTime,
  type Detail,
  newVersionCode,
  type PolicyState,
  ratesBody,
  shortCode,
  STATE_LABEL,
} from './policy-data';
import styles from './policies.module.css';
import { RateCards } from './RateCards';

// M18 · Gói & chính sách: bảng giá đang áp dụng cho lượt mở mới, danh sách phiên bản.
// "Tạo bản chính sách mới" sao chép bản đang áp dụng thành bản nháp (QL22) rồi mở màn soạn.

const CHIP: Record<PolicyState, string> = {
  current: ui.green,
  scheduled: ui.blue,
  past: ui.gray,
  draft: ui.amber,
};

/** Giá đã chốt với quán, dùng khi chưa có phiên bản nào để sao chép. */
const DEFAULT_RATES = [
  { kind: 'package', minutes: 60, age: 'adult', amount: '179000' },
  { kind: 'package', minutes: 60, age: 'child', amount: '125300' },
  { kind: 'package', minutes: 90, age: 'adult', amount: '239000' },
  { kind: 'package', minutes: 90, age: 'child', amount: '167300' },
  { kind: 'extension', minutes: 30, age: 'adult', amount: '60000' },
  { kind: 'extension', minutes: 30, age: 'child', amount: '42000' },
  { kind: 'extension', minutes: 60, age: 'adult', amount: '120000' },
  { kind: 'extension', minutes: 60, age: 'child', amount: '84000' },
];

const today = () => dateTime(new Date().toISOString()).slice(0, 10);

export function PoliciesScreen({ publishedId }: { publishedId: string | null }) {
  const router = useRouter();
  const { handleAuthError, notify } = useManager();
  const { run, busy } = useManagerCommand();
  const [policies, setPolicies] = useState<Policy[] | null>(null);
  const [current, setCurrent] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [justPublished, setJustPublished] = useState(publishedId);

  const load = useCallback(async () => {
    try {
      const list = await api<Page<Policy>>('GET', '/manager/policies?limit=100');
      setPolicies(list.items);
      const { currentId } = classify(list.items);
      setCurrent(
        currentId ? (await api<PolicyDetail>('GET', `/manager/policies/${currentId}`)).policy : null,
      );
      setError('');
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    }
  }, [handleAuthError]);

  useEffect(() => {
    void load();
  }, [load]);

  const { state } = useMemo(() => classify(policies ?? []), [policies]);
  const sorted = useMemo(
    () =>
      [...(policies ?? [])].sort((a, b) => {
        const rank = (p: Policy) => ({ draft: 0, scheduled: 1, current: 2, past: 3 })[state(p)];
        return rank(a) - rank(b) || Date.parse(b.effectiveAt) - Date.parse(a.effectiveAt);
      }),
    [policies, state],
  );
  const drafts = sorted.filter((p) => p.status === 'draft');
  const scheduled = sorted.filter((p) => state(p) === 'scheduled');
  const published = justPublished ? policies?.find((p) => p.id === justPublished) : undefined;

  const createDraft = async () => {
    const body = {
      versionCode: newVersionCode(),
      name: `Bảng giá ${today()}`,
      effectiveAt: new Date().toISOString(),
      childUnderAge: current?.childUnderAge ?? 12,
      childPayPercent: current?.childPayPercent ?? 70,
      rates: current ? ratesBody(current.rates) : DEFAULT_RATES,
      promotions: (current?.promotions ?? []).map((p) => ({
        name: p.name,
        startsAt: p.startsAt,
        endsAt: p.endsAt,
      })),
    };
    const result = await run<Policy>('create', 'POST', '/manager/policies', body);
    if (result.error !== undefined) return notify(result.error, 'error');
    router.push(`/quan-ly/chinh-sach/${result.data.id}`);
  };

  return (
    <div className={ui.page}>
      <header className={ui.head}>
        <p className={ui.eyebrow}>QUẢN TRỊ & BÁO CÁO</p>
        <div className={ui.headRow}>
          <div>
            <h1>Gói & chính sách</h1>
            <p className={ui.sub}>Giá vé, trẻ em, gia hạn và ưu đãi ngày lễ cho lượt mở mới</p>
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => void createDraft()}
            disabled={!policies || !!busy}
          >
            <FilePlus2 size={17} aria-hidden="true" />
            {busy ? 'Đang tạo…' : 'Tạo bản chính sách mới'}
          </button>
        </div>
      </header>

      {published ? (
        <div className={styles.published} role="status">
          <span>
            Đã công bố <b>{published.name}</b>.{' '}
            {Date.parse(published.effectiveAt) > Date.now()
              ? `Lượt mở từ ${dateTime(published.effectiveAt)} sẽ dùng bảng giá này.`
              : 'Các lượt mở từ bây giờ dùng bảng giá này; bàn đang phục vụ giữ giá lúc mở.'}
          </span>
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => {
              setJustPublished(null);
              router.replace('/quan-ly/chinh-sach');
            }}
            aria-label="Ẩn"
          >
            <X size={17} />
          </button>
        </div>
      ) : null}

      <p className={ui.note}>
        <Info size={18} aria-hidden="true" />
        Bàn đang phục vụ giữ chính sách tại lúc mở lượt. Công bố giá mới không đổi bill của lượt hiện tại.
      </p>

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}
      {!policies && !error ? <p className={ui.boxText}>Đang tải…</p> : null}

      {policies ? (
        <>
          <div className={styles.currentHead}>
            <h2>Đang áp dụng cho lượt mở mới</h2>
            {current ? (
              <span className={styles.meta}>
                {current.name} · từ {dateTime(current.effectiveAt)}
              </span>
            ) : null}
          </div>
          {current ? (
            <RateCards policy={current} />
          ) : (
            <p className={`${ui.box} ${styles.none}`}>
              Chưa có bảng giá nào được công bố. Nhân viên chưa mở lượt được cho tới khi có bảng giá.
            </p>
          )}

          {scheduled.map((p) => (
            <p key={p.id} className={styles.scheduled}>
              <CalendarClock size={18} aria-hidden="true" />
              <span>
                <b>{p.name}</b> đã hẹn áp dụng từ <b>{dateTime(p.effectiveAt)}</b>. Lượt mở trước giờ đó vẫn
                dùng bảng giá hiện tại.
              </span>
            </p>
          ))}

          {drafts.length ? (
            <p className={styles.draftNote}>
              Đang có {drafts.length} bản nháp chưa công bố.{' '}
              <Link href={`/quan-ly/chinh-sach/${drafts[0]!.id}`}>Tiếp tục soạn {drafts[0]!.name}</Link>
            </p>
          ) : null}

          <section className={`${ui.box} ${styles.table}`}>
            <h2 className={styles.tableTitle}>Các phiên bản chính sách</h2>
            <div className={`${styles.row} ${styles.rowHead}`} aria-hidden="true">
              <span>Phiên bản</span>
              <span>Trạng thái</span>
              <span>Hiệu lực từ</span>
              <span>Công bố lúc</span>
              <span />
            </div>
            {sorted.map((p) => {
              const s = state(p);
              return (
                <div key={p.id} className={styles.row}>
                  <span className={styles.name}>
                    <b>{p.name}</b>
                    <small>{shortCode(p.versionCode)}</small>
                  </span>
                  <span>
                    <span className={`${ui.chip} ${CHIP[s]}`}>
                      {s === 'past' ? null : <i aria-hidden="true" />}
                      {STATE_LABEL[s]}
                    </span>
                  </span>
                  <span className="num">{p.status === 'draft' ? '—' : dateTime(p.effectiveAt)}</span>
                  <span className="num">{p.publishedAt ? dateTime(p.publishedAt) : '—'}</span>
                  <span className={styles.action}>
                    <Link href={`/quan-ly/chinh-sach/${p.id}`} className="btn btn-ghost">
                      {p.status === 'draft' ? 'Soạn tiếp' : 'Xem'}
                    </Link>
                  </span>
                </div>
              );
            })}
          </section>
          <p className={styles.foot}>
            Bản đã công bố không sửa được để giữ đúng bill cũ. Muốn đổi giá thì tạo bản mới rồi công bố.
          </p>
        </>
      ) : null}
    </div>
  );
}
