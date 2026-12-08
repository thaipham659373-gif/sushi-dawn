'use client';

import { ArrowRight, Landmark, QrCode, Receipt, UserCog, UtensilsCrossed, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { vnd } from '@/lib/format';
import type { BankConfig, ReportOverview, RevenueRow } from '@/lib/manager-types';
import { businessDate } from './bill/bill-data';
import { BarChart } from './_report/BarChart';
import { type Period, periodQuery, pointLabel, validPeriod } from './_report/period';
import { PeriodPicker } from './_report/PeriodPicker';
import report from './_report/report.module.css';
import { usePeriod } from './_report/use-period';
import { useManager } from './ManagerProvider';
import styles from './overview.module.css';
import ui from '@/components/noi-bo/ui.module.css';

// M03 · Tổng quan kinh doanh: doanh thu thuần, tiền vào, tiền trả khách, dòng tiền ròng, khách và lượt
// trong kỳ đã chọn (QL01); biểu đồ doanh thu 7 ngày gần nhất (QL02). Dưới cùng là lối tắt quản trị.
// Số liệu đã tải được giữ lại để khi mất mạng vẫn xem được, kèm thời điểm tải (M27).

type Cached = { at: string; period: Period; overview: ReportOverview };
const CACHE = 'sd-manager-overview';

export function OverviewScreen() {
  const { account, handleAuthError } = useManager();
  const [period, setPeriod] = usePeriod('today');
  const [overview, setOverview] = useState<ReportOverview | null>(null);
  const [series, setSeries] = useState<RevenueRow[] | null>(null);
  const [bank, setBank] = useState<BankConfig | null>(null);
  const [error, setError] = useState('');
  const [stale, setStale] = useState<string | null>(null);

  useEffect(() => {
    if (!validPeriod(period)) return;
    let cancelled = false;
    setOverview(null);
    api<ReportOverview>('GET', '/manager/reports/overview?' + periodQuery(period))
      .then((o) => {
        if (cancelled) return;
        setOverview(o);
        setStale(null);
        setError('');
        try {
          localStorage.setItem(CACHE, JSON.stringify({ at: new Date().toISOString(), period, overview: o }));
        } catch {
          /* bỏ qua */
        }
      })
      .catch((e) => {
        if (cancelled || handleAuthError(e)) return;
        // Mất mạng: hiện số liệu đã tải lần trước (nếu cùng kỳ) và ghi rõ thời điểm.
        try {
          const cached = JSON.parse(localStorage.getItem(CACHE) ?? 'null') as Cached | null;
          if (cached && cached.period.from === period.from && cached.period.to === period.to) {
            setOverview(cached.overview);
            setStale(cached.at);
            return;
          }
        } catch {
          /* bỏ qua */
        }
        setError(errorText(e));
      });
    return () => {
      cancelled = true;
    };
  }, [period, handleAuthError]);

  useEffect(() => {
    let cancelled = false;
    const last7 = {
      preset: 'custom' as const,
      from: businessDate(-6),
      to: businessDate(),
      groupBy: 'day' as const,
    };
    api<{ items: RevenueRow[] }>('GET', '/manager/reports/revenue?' + periodQuery(last7, { groupBy: 'day' }))
      .then((r) => !cancelled && setSeries(r.items))
      .catch(() => !cancelled && setSeries([]));
    api<BankConfig>('GET', '/manager/bank-account')
      .then((b) => !cancelled && setBank(b))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const points = useMemo(() => {
    const map = new Map((series ?? []).map((r) => [r.period, r]));
    return Array.from({ length: 7 }, (_, i) => businessDate(i - 6)).map((day) => ({
      key: day,
      label: pointLabel(day),
      value: Number(map.get(day)?.revenueVnd ?? 0),
      detail: map.get(day) ? `Tiền vào ${vnd(map.get(day)!.cashInVnd)}` : undefined,
    }));
  }, [series]);

  const net = overview ? Number(overview.cashInVnd) - Number(overview.cashOutVnd) : 0;
  const hasBank = !!bank?.bankAccount;

  return (
    <div className={ui.page}>
      <header className={ui.head}>
        <p className={ui.eyebrow}>QUẢN TRỊ & BÁO CÁO</p>
        <div className={ui.headRow}>
          <div>
            <h1>Tổng quan kinh doanh</h1>
            <p className={ui.sub}>Xin chào, {account.displayName}</p>
          </div>
          <Link href="/quan-ly/bill" className="btn btn-ghost">
            <Receipt size={17} aria-hidden="true" />
            Xem bill
          </Link>
        </div>
      </header>

      <PeriodPicker value={period} onChange={setPeriod} />

      {stale ? (
        <p className={styles.offline} role="status">
          <WifiOff size={18} aria-hidden="true" />
          Không tải được số liệu mới. Số dưới đây là dữ liệu đã tải lúc{' '}
          {new Date(stale).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false })}, không
          phải số hiện tại.
        </p>
      ) : null}
      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}

      <section className={report.tiles} aria-label="Tiền trong kỳ" aria-busy={!overview}>
        <article className={`${ui.stat} ${ui.statLead}`}>
          <p>Doanh thu thuần</p>
          <strong className="num">{overview ? vnd(overview.revenueVnd) : '…'}</strong>
          <small>Bill thu đủ trừ hoàn giảm giá</small>
        </article>
        <article className={ui.stat}>
          <p>Tiền vào</p>
          <strong className="num">{overview ? vnd(overview.cashInVnd) : '…'}</strong>
          <small>Quán thực nhận (đã trừ tiền thừa)</small>
        </article>
        <article className={ui.stat}>
          <p>Tiền trả khách</p>
          <strong className="num">{overview ? vnd(overview.cashOutVnd) : '…'}</strong>
          <small>Hoàn tiền thừa + hoàn giảm giá</small>
        </article>
        <article className={ui.stat}>
          <p>Dòng tiền ròng</p>
          <strong className="num">{overview ? vnd(net) : '…'}</strong>
          <small>Tiền vào trừ tiền trả khách</small>
        </article>
      </section>

      <div className={styles.split}>
        <section className={ui.box}>
          <BarChart
            title="Doanh thu thuần 7 ngày gần nhất"
            points={points}
            format={(v) => vnd(v)}
            empty={series ? 'Chưa có bill thu đủ trong 7 ngày qua.' : 'Đang tải…'}
          />
          <p className={report.note}>
            Xem chi tiết ở <Link href="/quan-ly/doanh-thu">Doanh thu</Link> và{' '}
            <Link href="/quan-ly/tien-vao-ra">Tiền vào / ra</Link>.
          </p>
        </section>
        <section className={ui.box}>
          <h2>Khách & phục vụ</h2>
          <dl className={styles.rows}>
            <div>
              <dt>Khách đã tham gia</dt>
              <dd className="num">{overview ? `${overview.guests} người` : '…'}</dd>
            </div>
            <div>
              <dt>Lượt buffet</dt>
              <dd className="num">{overview ? `${overview.visits} lượt` : '…'}</dd>
            </div>
            <div>
              <dt>Trung bình mỗi lượt</dt>
              <dd className="num">
                {overview && overview.visits
                  ? `${(overview.guests / overview.visits).toFixed(1).replace('.', ',')} người`
                  : '—'}
              </dd>
            </div>
          </dl>
          <p className={report.note}>
            <Link href="/quan-ly/khach-hang">Khách hàng</Link> ·{' '}
            <Link href="/quan-ly/thoi-gian">Thời gian phục vụ</Link>
          </p>
        </section>
      </div>

      <h2 className={styles.shortcutTitle}>Quản trị</h2>
      <div className={styles.cards}>
        <Link href="/quan-ly/thuc-don" className={styles.card}>
          <UtensilsCrossed size={20} aria-hidden="true" />
          <span>Thực đơn</span>
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <Link href="/quan-ly/nhan-vien" className={styles.card}>
          <UserCog size={20} aria-hidden="true" />
          <span>Tài khoản nhân viên</span>
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <Link href="/quan-ly/ban" className={styles.card}>
          <QrCode size={20} aria-hidden="true" />
          <span>Bàn & mã QR</span>
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <Link href="/quan-ly/nhan-chuyen-khoan" className={styles.card}>
          <Landmark size={20} aria-hidden="true" />
          <span>
            Nhận chuyển khoản
            {bank ? (
              <small className={hasBank ? styles.okTag : styles.warnTag}>
                {hasBank ? 'Đang dùng' : 'Chưa cấu hình'}
              </small>
            ) : null}
          </span>
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
