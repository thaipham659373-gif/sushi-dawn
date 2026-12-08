'use client';

import { ChevronRight, Info, Search } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { vnd } from '@/lib/format';
import type { InvoiceSummary, Page } from '@/lib/manager-types';
import { useManager } from '../ManagerProvider';
import ui from '@/components/noi-bo/ui.module.css';
import { businessDate, dateTime, dayLabel, shortInvoice, STATUS_LABEL } from './bill-data';
import styles from './invoices.module.css';

// M07 · Bill & giao dịch (chỉ xem): tìm theo mã bill, chọn kỳ theo ngày kinh doanh (09:00 → 09:00 hôm sau),
// lọc trạng thái. Bấm một bill để xem dòng tính tiền, khoản thu, sửa, hoàn và ảnh chứng từ.
// Quản lý không thu, hoàn hay sửa tiền ở đây: việc đó do nhân viên làm.

type Period = 'today' | '7' | '30' | 'custom';
const PERIODS: { key: Period; label: string }[] = [
  { key: 'today', label: 'Hôm nay' },
  { key: '7', label: '7 ngày' },
  { key: '30', label: '30 ngày' },
  { key: 'custom', label: 'Tùy chọn' },
];

function range(period: Period, from: string, to: string) {
  if (period === 'today') return { from: businessDate(), to: businessDate() };
  if (period === '7') return { from: businessDate(-6), to: businessDate() };
  if (period === '30') return { from: businessDate(-29), to: businessDate() };
  return { from, to };
}

export function InvoicesScreen() {
  const { handleAuthError } = useManager();
  const [period, setPeriod] = useState<Period>('7');
  const [customFrom, setCustomFrom] = useState(businessDate(-6));
  const [customTo, setCustomTo] = useState(businessDate());
  const [status, setStatus] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<InvoiceSummary[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const { from, to } = range(period, customFrom, customTo);
  const badRange = !from || !to || from > to;

  const query = useCallback(
    (cursor?: string | null) => {
      const q = new URLSearchParams({ limit: '100' });
      // Tìm theo mã thì bỏ giới hạn kỳ để thấy cả bill cũ.
      if (!search) {
        q.set('fromBusinessDate', from);
        q.set('toBusinessDate', to);
      } else q.set('invoiceCode', search);
      if (status) q.set('status', status);
      if (cursor) q.set('cursor', cursor);
      return '/manager/invoices?' + q.toString();
    },
    [from, to, status, search],
  );

  const load = useCallback(async () => {
    if (badRange && !search) return;
    setItems(null);
    try {
      const page = await api<Page<InvoiceSummary>>('GET', query());
      setItems(page.items);
      setNextCursor(page.nextCursor);
      setError('');
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    }
  }, [query, badRange, search, handleAuthError]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadMore = async () => {
    if (!nextCursor) return;
    try {
      const page = await api<Page<InvoiceSummary>>('GET', query(nextCursor));
      setItems((list) => [...(list ?? []), ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    }
  };

  const summary = useMemo(() => {
    const list = items ?? [];
    const paid = list.filter((i) => i.status === 'paid');
    return {
      count: list.length,
      paid: paid.length,
      open: list.length - paid.length,
      total: paid.reduce((s, i) => s + Number(i.totalDueVnd), 0),
    };
  }, [items]);

  return (
    <div className={ui.page}>
      <header className={ui.head}>
        <p className={ui.eyebrow}>QUẢN TRỊ & BÁO CÁO</p>
        <h1>Bill & giao dịch</h1>
        <p className={ui.sub}>Xem bill và chứng từ · Chỉ xem</p>
      </header>

      <div className={styles.filters}>
        <label className={styles.search}>
          <Search size={17} aria-hidden="true" />
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value.toUpperCase())}
            placeholder="Tìm theo mã bill, ví dụ SD9B53"
            aria-label="Tìm theo mã bill"
            spellCheck={false}
          />
        </label>
        <select
          className={styles.select}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Trạng thái bill"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="paid">Đã thu đủ</option>
          <option value="checkout">Chưa thu đủ</option>
        </select>
      </div>

      <div className={styles.periodRow}>
        <div className={`${ui.tabs} ${styles.periods}`} role="group" aria-label="Kỳ">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              className={period === p.key ? ui.tabOn : ui.tab}
              aria-pressed={period === p.key}
              onClick={() => setPeriod(p.key)}
              disabled={!!search}
            >
              {p.label}
            </button>
          ))}
        </div>
        {period === 'custom' && !search ? (
          <div className={styles.dates}>
            <label>
              Từ ngày
              <input
                type="date"
                value={customFrom}
                max={customTo}
                onChange={(e) => setCustomFrom(e.target.value)}
              />
            </label>
            <label>
              Đến ngày
              <input
                type="date"
                value={customTo}
                min={customFrom}
                max={businessDate()}
                onChange={(e) => setCustomTo(e.target.value)}
              />
            </label>
          </div>
        ) : null}
        <p className={styles.periodText}>
          {search
            ? `Đang tìm mã "${search}" ở mọi ngày`
            : badRange
              ? 'Chọn khoảng ngày hợp lệ'
              : from === to
                ? `Ngày kinh doanh ${dayLabel(from)}`
                : `${dayLabel(from)} → ${dayLabel(to)}`}
        </p>
      </div>

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}

      {items ? (
        <section className={`${ui.stats} ${styles.stats3}`} aria-label="Tóm tắt">
          <article className={`${ui.stat} ${ui.statLead}`}>
            <p>Đã thu đủ</p>
            <strong className="num">{vnd(summary.total)}</strong>
            <small>{summary.paid} bill</small>
          </article>
          <article className={ui.stat}>
            <p>Số bill</p>
            <strong className="num">{summary.count}</strong>
            <small>{nextCursor ? 'Còn nữa, bấm Xem thêm' : 'Trong kỳ đã chọn'}</small>
          </article>
          <article className={ui.stat}>
            <p>Chưa thu đủ</p>
            <strong className="num">{summary.open}</strong>
            <small>Đã chốt, đang chờ thu</small>
          </article>
        </section>
      ) : null}

      <section className={`${ui.box} ${styles.table}`} aria-busy={!items}>
        <div className={`${styles.row} ${styles.rowHead}`} aria-hidden="true">
          <span>Mã bill</span>
          <span>Thời điểm</span>
          <span>Tổng bill</span>
          <span>Trạng thái</span>
          <span />
        </div>
        {!items && !error ? <p className={styles.empty}>Đang tải…</p> : null}
        {items && !items.length ? (
          <p className={styles.empty}>
            {search ? `Không có bill nào có mã chứa "${search}".` : 'Không có bill nào trong kỳ này.'}
          </p>
        ) : null}
        {items?.map((inv) => (
          <Link key={inv.id} href={`/quan-ly/bill/${inv.id}`} className={styles.row}>
            <span className={`${styles.code} num`} title={inv.invoiceCode}>
              {shortInvoice(inv.invoiceCode)}
            </span>
            <span className={styles.when}>
              {inv.paidInFullAt ? `Thu đủ ${dateTime(inv.paidInFullAt)}` : `Chốt ${dateTime(inv.createdAt)}`}
            </span>
            <span className={`${styles.money} num`}>{vnd(inv.totalDueVnd)}</span>
            <span>
              <span className={`${ui.chip} ${inv.status === 'paid' ? ui.green : ui.amber}`}>
                <i aria-hidden="true" />
                {STATUS_LABEL[inv.status] ?? inv.status}
              </span>
            </span>
            <span className={styles.go} aria-hidden="true">
              <ChevronRight size={18} />
            </span>
          </Link>
        ))}
        {nextCursor ? (
          <button type="button" className={styles.more} onClick={() => void loadMore()}>
            Xem thêm
          </button>
        ) : null}
      </section>

      <p className={ui.note}>
        <Info size={18} aria-hidden="true" />
        Ngày kinh doanh tính từ 09:00 đến trước 09:00 hôm sau. Quản lý chỉ xem; thu, hoàn hay sửa khoản tiền
        do nhân viên làm ở web nhân viên.
      </p>
    </div>
  );
}
