'use client';

import { Info } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { vnd } from '@/lib/format';
import type { CashMovement, RevenueRow } from '@/lib/manager-types';
import { dateTime } from '../bill/bill-data';
import { fetchAll } from '../_report/fetch-all';
import { periodQuery, validPeriod } from '../_report/period';
import { PeriodPicker } from '../_report/PeriodPicker';
import report from '../_report/report.module.css';
import { usePeriod } from '../_report/use-period';
import { useManager } from '../ManagerProvider';
import ui from '../ui.module.css';

// M06 · Tiền vào và tiền trả khách. Tiền vào = khách đưa − tiền thừa trả ngay; tiền ra hiện chỉ có hoàn tiền
// cho khách (hoàn tiền thừa, hoàn giảm giá), không có chi phí vận hành. Tổng lấy từ QL02 (chính xác cả kỳ),
// chia theo phương thức và danh sách giao dịch lấy từ QL03.

const KIND: Record<CashMovement['kind'], string> = {
  payment: 'Thu tiền',
  overpayment: 'Hoàn tiền thừa',
  sale_reduction: 'Hoàn giảm giá',
};
const METHOD: Record<string, string> = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản' };
const PAGE = 50;

export function CashFlowScreen() {
  const { handleAuthError } = useManager();
  const [period, setPeriod] = usePeriod('7');
  const [totals, setTotals] = useState<{ in: number; out: number } | null>(null);
  const [moves, setMoves] = useState<{ items: CashMovement[]; complete: boolean } | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!validPeriod(period)) return;
    let cancelled = false;
    setTotals(null);
    setMoves(null);
    setShown(PAGE);
    api<{ items: RevenueRow[] }>(
      'GET',
      '/manager/reports/revenue?' + periodQuery(period, { groupBy: 'year' }),
    )
      .then((r) => {
        if (cancelled) return;
        setTotals({
          in: r.items.reduce((s, x) => s + Number(x.cashInVnd), 0),
          out: r.items.reduce((s, x) => s + Number(x.cashOutVnd), 0),
        });
        setError('');
      })
      .catch((e) => !cancelled && !handleAuthError(e) && setError(errorText(e)));
    fetchAll<CashMovement>('/manager/reports/cash-flow?' + periodQuery(period))
      .then((m) => !cancelled && setMoves(m))
      .catch((e) => !cancelled && !handleAuthError(e) && setError(errorText(e)));
    return () => {
      cancelled = true;
    };
  }, [period, handleAuthError]);

  const byMethod = useMemo(() => {
    const sum = { cash: { in: 0, out: 0 }, bank_transfer: { in: 0, out: 0 } } as Record<
      string,
      { in: number; out: number }
    >;
    for (const m of moves?.items ?? []) {
      const s = sum[m.method] ?? (sum[m.method] = { in: 0, out: 0 });
      s.in += Number(m.incomingVnd);
      s.out += Number(m.outgoingVnd);
    }
    return sum;
  }, [moves]);
  const change = (moves?.items ?? []).reduce((s, m) => s + Number(m.cashChangeVnd), 0);
  const list = [...(moves?.items ?? [])].reverse();

  return (
    <div className={ui.page}>
      <header className={ui.head}>
        <p className={ui.eyebrow}>BÁO CÁO</p>
        <h1>Tiền vào và tiền trả khách</h1>
        <p className={ui.sub}>Đối chiếu tiền mặt và chuyển khoản · chỉ xem</p>
      </header>

      <PeriodPicker value={period} onChange={setPeriod} />

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}

      <section className={report.tiles} aria-label="Tổng tiền trong kỳ" aria-busy={!totals}>
        <article className={`${ui.stat} ${ui.statLead}`}>
          <p>Tiền vào</p>
          <strong className="num">{totals ? vnd(totals.in) : '…'}</strong>
          <small>Quán thực nhận, đã trừ tiền thừa trả ngay</small>
        </article>
        <article className={ui.stat}>
          <p>Tiền trả khách</p>
          <strong className="num">{totals ? vnd(totals.out) : '…'}</strong>
          <small>Hoàn tiền thừa + hoàn giảm giá</small>
        </article>
        <article className={ui.stat}>
          <p>Dòng tiền ròng</p>
          <strong className="num">{totals ? vnd(totals.in - totals.out) : '…'}</strong>
          <small>Tiền vào trừ tiền trả khách</small>
        </article>
      </section>

      <section className={report.tiles} aria-label="Theo phương thức" aria-busy={!moves}>
        <article className={ui.stat}>
          <p>Tiền mặt thu vào</p>
          <strong className="num">{moves ? vnd(byMethod.cash!.in) : '…'}</strong>
          <small className="num">
            {moves ? `Hoàn ${vnd(byMethod.cash!.out)} · tiền thừa đã trả ${vnd(change)}` : ' '}
          </small>
        </article>
        <article className={ui.stat}>
          <p>Chuyển khoản thu vào</p>
          <strong className="num">{moves ? vnd(byMethod.bank_transfer!.in) : '…'}</strong>
          <small className="num">{moves ? `Hoàn ${vnd(byMethod.bank_transfer!.out)}` : ' '}</small>
        </article>
      </section>

      <section className={ui.box}>
        <h2 className={report.sectionTitle}>Giao dịch trong kỳ</h2>
        <p className={ui.boxText}>
          {moves
            ? `${moves.items.length} giao dịch${moves.complete ? '' : ' (kỳ quá dài, mới tải một phần)'} · mới nhất ở trên`
            : 'Đang tải…'}
        </p>
        {moves && moves.items.length ? (
          <div className={report.tableWrap}>
            <table className={report.table}>
              <thead>
                <tr>
                  <th>Thời điểm</th>
                  <th>Loại</th>
                  <th>Phương thức</th>
                  <th className={report.r}>Khách đưa</th>
                  <th className={report.r}>Tiền thừa</th>
                  <th className={report.r}>Vào</th>
                  <th className={report.r}>Ra</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.slice(0, shown).map((m) => (
                  <tr key={m.kind + m.id}>
                    <td className="num">{dateTime(m.occurredAt)}</td>
                    <td>{KIND[m.kind] ?? m.kind}</td>
                    <td>{METHOD[m.method] ?? m.method}</td>
                    <td className={`${report.r} num`}>{m.kind === 'payment' ? vnd(m.receivedVnd) : '—'}</td>
                    <td className={`${report.r} num`}>
                      {m.kind === 'payment' && Number(m.cashChangeVnd) ? vnd(m.cashChangeVnd) : '—'}
                    </td>
                    <td className={`${report.r} num`}>{Number(m.incomingVnd) ? vnd(m.incomingVnd) : '—'}</td>
                    <td className={`${report.r} num`}>{Number(m.outgoingVnd) ? vnd(m.outgoingVnd) : '—'}</td>
                    <td>
                      <Link href={`/quan-ly/bill/${m.invoiceId}`}>Bill</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : moves ? (
          <p className={report.note}>Không có giao dịch nào trong kỳ này.</p>
        ) : null}
        {moves && list.length > shown ? (
          <button type="button" className={report.more} onClick={() => setShown((n) => n + PAGE)}>
            Xem thêm ({list.length - shown})
          </button>
        ) : null}
      </section>

      <p className={`${ui.note} ${report.footNote}`}>
        <Info size={18} aria-hidden="true" />
        <span>
          Khoản thu đã sửa (đếm nhầm tiền) hiện theo số sau khi sửa, không cộng trùng khoản gốc. Lịch sử sửa
          xem ở trang chi tiết bill.
        </span>
      </p>
    </div>
  );
}
