'use client';

import { Info } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import type { GuestRow } from '@/lib/manager-types';
import { BarChart } from '../_report/BarChart';
import { fitGroup, periodKeys, periodQuery, pointLabel, validPeriod } from '../_report/period';
import { PeriodPicker } from '../_report/PeriodPicker';
import report from '../_report/report.module.css';
import { usePeriod } from '../_report/use-period';
import { useManager } from '../ManagerProvider';
import ui from '@/components/noi-bo/ui.module.css';

// M10 · Khách hàng: số khách đã thực sự tham gia (đã xác nhận bàn), chia người lớn / trẻ em, và số lượt buffet.
// Khách quét QR rồi bỏ đi trước khi bàn được xác nhận không được tính.

const num = (n: number) => n.toLocaleString('vi-VN');

export function GuestsScreen() {
  const { handleAuthError } = useManager();
  const [period, setPeriod] = usePeriod('7');
  const [rows, setRows] = useState<GuestRow[] | null>(null);
  const [error, setError] = useState('');
  const groupBy = fitGroup(period);

  useEffect(() => {
    if (!validPeriod(period)) return;
    let cancelled = false;
    setRows(null);
    api<{ items: GuestRow[] }>(
      'GET',
      '/manager/reports/guests?' + periodQuery(period, { groupBy, limit: '100' }),
    )
      .then((r) => {
        if (!cancelled) {
          setRows(r.items);
          setError('');
        }
      })
      .catch((e) => !cancelled && !handleAuthError(e) && setError(errorText(e)));
    return () => {
      cancelled = true;
    };
  }, [period, groupBy, handleAuthError]);

  const sum = useMemo(
    () =>
      (rows ?? []).reduce(
        (s, r) => ({
          visits: s.visits + r.visits,
          participants: s.participants + r.participants,
          adults: s.adults + r.adults,
          children: s.children + r.children,
        }),
        { visits: 0, participants: 0, adults: 0, children: 0 },
      ),
    [rows],
  );
  const points = useMemo(() => {
    const map = new Map((rows ?? []).map((r) => [r.day, r]));
    return periodKeys({ ...period, groupBy }).map((k) => {
      const r = map.get(k);
      return {
        key: k,
        label: pointLabel(k),
        value: r?.participants ?? 0,
        detail: r ? `${r.adults} người lớn · ${r.children} trẻ em · ${r.visits} lượt` : undefined,
      };
    });
  }, [rows, period, groupBy]);
  const groupText = groupBy === 'day' ? 'ngày' : groupBy === 'month' ? 'tháng' : 'năm';

  return (
    <div className={ui.page}>
      <header className={ui.head}>
        <p className={ui.eyebrow}>BÁO CÁO</p>
        <h1>Khách hàng</h1>
        <p className={ui.sub}>Khách đã tham gia buffet · chỉ xem</p>
      </header>

      <PeriodPicker value={period} onChange={setPeriod} withGroup />

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}

      <section className={report.tiles} aria-label="Khách trong kỳ" aria-busy={!rows}>
        <article className={`${ui.stat} ${ui.statLead}`}>
          <p>Khách đã tham gia</p>
          <strong className="num">{rows ? `${num(sum.participants)} người` : '…'}</strong>
          <small>Tính theo bàn đã xác nhận</small>
        </article>
        <article className={ui.stat}>
          <p>Người lớn / trẻ em</p>
          <strong className="num">{rows ? `${num(sum.adults)} / ${num(sum.children)}` : '…'}</strong>
          <small>Theo số khách khai khi mở bàn</small>
        </article>
        <article className={ui.stat}>
          <p>Lượt buffet</p>
          <strong className="num">{rows ? `${num(sum.visits)} lượt` : '…'}</strong>
          <small>
            {rows && sum.visits
              ? `Trung bình ${(sum.participants / sum.visits).toFixed(1).replace('.', ',')} người mỗi lượt`
              : 'Một lượt = một bàn từ mở đến đóng'}
          </small>
        </article>
      </section>

      <section className={`${ui.box} ${report.stack}`}>
        <BarChart
          title={`Khách đã tham gia theo ${groupText}`}
          points={points}
          format={(v) => `${num(v)} người`}
          unit="người"
          empty={rows ? 'Chưa có khách trong kỳ này.' : 'Đang tải…'}
        />
        {rows && rows.length ? (
          <div className={report.tableWrap}>
            <table className={report.table}>
              <thead>
                <tr>
                  <th>Kỳ</th>
                  <th className={report.r}>Khách</th>
                  <th className={report.r}>Người lớn</th>
                  <th className={report.r}>Trẻ em</th>
                  <th className={report.r}>Lượt</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.day}>
                    <td>
                      {r.day.length === 10 ? `${pointLabel(r.day)}/${r.day.slice(0, 4)}` : pointLabel(r.day)}
                    </td>
                    <td className={`${report.r} num`}>{num(r.participants)}</td>
                    <td className={`${report.r} num`}>{num(r.adults)}</td>
                    <td className={`${report.r} num`}>{num(r.children)}</td>
                    <td className={`${report.r} num`}>{num(r.visits)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Tổng</td>
                  <td className={`${report.r} num`}>{num(sum.participants)}</td>
                  <td className={`${report.r} num`}>{num(sum.adults)}</td>
                  <td className={`${report.r} num`}>{num(sum.children)}</td>
                  <td className={`${report.r} num`}>{num(sum.visits)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : null}
        {period.groupBy === 'day' && groupBy === 'month' ? (
          <p className={report.note}>Kỳ dài hơn 2 tháng nên biểu đồ tự gộp theo tháng.</p>
        ) : null}
      </section>

      <p className={`${ui.note} ${report.footNote}`}>
        <Info size={18} aria-hidden="true" />
        <span>Khách quét QR nhưng rời đi trước khi nhân viên xác nhận bàn không được tính vào báo cáo.</span>
      </p>
    </div>
  );
}
