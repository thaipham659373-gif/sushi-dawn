'use client';

import { Info } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { vnd } from '@/lib/format';
import type { CashMovement, RevenueRow } from '@/lib/manager-types';
import { BarChart } from '../_report/BarChart';
import { fetchAll } from '@/lib/fetch-all';
import { fitGroup, periodKeys, periodQuery, pointLabel, validPeriod } from '../_report/period';
import { PeriodPicker } from '../_report/PeriodPicker';
import report from '../_report/report.module.css';
import { usePeriod } from '../_report/use-period';
import { useManager } from '../ManagerProvider';
import ui from '@/components/noi-bo/ui.module.css';

// M05 · Doanh thu: doanh thu thuần = bill thu đủ (theo ngày thu đủ) − hoàn giảm giá bán (theo ngày hoàn).
// Tiền nhận thừa / hoàn tiền thừa không làm tăng giảm doanh thu. Số "Hoàn giảm giá" cộng từ QL03.

export function RevenueScreen() {
  const { handleAuthError } = useManager();
  const [period, setPeriod] = usePeriod('7');
  const [rows, setRows] = useState<RevenueRow[] | null>(null);
  const [reductions, setReductions] = useState<{ total: number; complete: boolean } | null>(null);
  const [error, setError] = useState('');
  const groupBy = fitGroup(period);

  useEffect(() => {
    if (!validPeriod(period)) return;
    let cancelled = false;
    setRows(null);
    setReductions(null);
    api<{ items: RevenueRow[] }>(
      'GET',
      '/manager/reports/revenue?' + periodQuery(period, { groupBy, limit: '100' }),
    )
      .then((r) => {
        if (!cancelled) {
          setRows(r.items);
          setError('');
        }
      })
      .catch((e) => !cancelled && !handleAuthError(e) && setError(errorText(e)));
    fetchAll<CashMovement>('/manager/reports/cash-flow?' + periodQuery(period))
      .then(({ items, complete }) => {
        if (cancelled) return;
        const total = items
          .filter((m) => m.kind === 'sale_reduction')
          .reduce((s, m) => s + Number(m.outgoingVnd), 0);
        setReductions({ total, complete });
      })
      .catch(() => !cancelled && setReductions(null));
    return () => {
      cancelled = true;
    };
  }, [period, groupBy, handleAuthError]);

  const net = (rows ?? []).reduce((s, r) => s + Number(r.revenueVnd), 0);
  const cashIn = (rows ?? []).reduce((s, r) => s + Number(r.cashInVnd), 0);
  const cashOut = (rows ?? []).reduce((s, r) => s + Number(r.cashOutVnd), 0);
  const points = useMemo(() => {
    const map = new Map((rows ?? []).map((r) => [r.period, r]));
    return periodKeys({ ...period, groupBy }).map((k) => ({
      key: k,
      label: pointLabel(k),
      value: Number(map.get(k)?.revenueVnd ?? 0),
    }));
  }, [rows, period, groupBy]);
  const groupText = groupBy === 'day' ? 'ngày' : groupBy === 'month' ? 'tháng' : 'năm';

  return (
    <div className={ui.page}>
      <header className={ui.head}>
        <p className={ui.eyebrow}>BÁO CÁO</p>
        <h1>Doanh thu</h1>
        <p className={ui.sub}>Bill đã thu đủ trừ khoản hoàn giảm giá bán · chỉ xem</p>
      </header>

      <PeriodPicker value={period} onChange={setPeriod} withGroup />

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}

      <section className={report.tiles} aria-label="Doanh thu trong kỳ" aria-busy={!rows}>
        <article className={ui.stat}>
          <p>Bill đã thu đủ</p>
          <strong className="num">{rows && reductions ? vnd(net + reductions.total) : '…'}</strong>
          <small>Tính vào ngày thu đủ</small>
        </article>
        <article className={ui.stat}>
          <p>Hoàn giảm giá bán</p>
          <strong className="num">{reductions ? vnd(reductions.total) : '…'}</strong>
          <small>
            {reductions && !reductions.complete ? 'Kỳ quá dài, mới cộng một phần' : 'Ghi giảm vào ngày hoàn'}
          </small>
        </article>
        <article className={`${ui.stat} ${ui.statLead}`}>
          <p>Doanh thu thuần</p>
          <strong className="num">{rows ? vnd(net) : '…'}</strong>
          <small>Không trừ tiền thừa thêm lần nữa</small>
        </article>
      </section>

      <section className={`${ui.box} ${report.stack}`}>
        <BarChart
          title={`Doanh thu thuần theo ${groupText}`}
          points={points}
          format={(v) => vnd(v)}
          empty={rows ? 'Chưa có bill thu đủ trong kỳ này.' : 'Đang tải…'}
        />
        {rows && rows.length ? (
          <div className={report.tableWrap}>
            <table className={report.table}>
              <thead>
                <tr>
                  <th>Kỳ</th>
                  <th className={report.r}>Doanh thu thuần</th>
                  <th className={report.r}>Tiền vào</th>
                  <th className={report.r}>Tiền trả khách</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.period}>
                    <td>
                      {r.period.length === 10
                        ? pointLabel(r.period) + '/' + r.period.slice(0, 4)
                        : pointLabel(r.period)}
                    </td>
                    <td className={`${report.r} num`}>{vnd(r.revenueVnd)}</td>
                    <td className={`${report.r} num`}>{vnd(r.cashInVnd)}</td>
                    <td className={`${report.r} num`}>{vnd(r.cashOutVnd)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Tổng</td>
                  <td className={`${report.r} num`}>{vnd(net)}</td>
                  <td className={`${report.r} num`}>{vnd(cashIn)}</td>
                  <td className={`${report.r} num`}>{vnd(cashOut)}</td>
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
        <span>
          Doanh thu chỉ tính bill đã xác nhận thu đủ. Tiền khách đưa dư và khoản hoàn tiền thừa không làm thay
          đổi doanh thu. Đối chiếu từng bill ở <Link href="/quan-ly/bill">Bill & giao dịch</Link>.
        </span>
      </p>
    </div>
  );
}
