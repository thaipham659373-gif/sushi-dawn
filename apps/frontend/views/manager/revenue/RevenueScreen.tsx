'use client';

import { useRevenue } from '@/controllers/manager/use-revenue';
import { Info } from 'lucide-react';
import Link from 'next/link';
import { vnd } from '@/views/shared/format';
import { BarChart } from '@/views/manager/report/BarChart';
import { pointLabel } from '@/models/manager/period';
import { PeriodPicker } from '@/views/manager/report/PeriodPicker';
import report from '@/views/manager/report/report.module.css';
import ui from '@/views/shared/ui.module.css';

// M05 · Doanh thu: doanh thu thuần = bill thu đủ (theo ngày thu đủ) − hoàn giảm giá bán (theo ngày hoàn).
// Tiền nhận thừa / hoàn tiền thừa không làm tăng giảm doanh thu. Số "Hoàn giảm giá" cộng từ QL03.

export function RevenueScreen() {
  const { period, setPeriod, rows, reductions, error, groupBy, net, cashIn, cashOut, points, groupText } =
    useRevenue();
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
