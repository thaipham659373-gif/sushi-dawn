'use client';

import { useGuests } from '@/controllers/manager/use-guests';
import { Info } from 'lucide-react';
import { BarChart } from '@/views/manager/report/BarChart';
import { pointLabel } from '@/models/manager/period';
import { PeriodPicker } from '@/views/manager/report/PeriodPicker';
import report from '@/views/manager/report/report.module.css';
import ui from '@/views/shared/ui.module.css';

// M10 · Khách hàng: số khách đã thực sự tham gia (đã xác nhận bàn), chia người lớn / trẻ em, và số lượt buffet.
// Khách quét QR rồi bỏ đi trước khi bàn được xác nhận không được tính.

const num = (n: number) => n.toLocaleString('vi-VN');

export function GuestsScreen() {
  const { period, setPeriod, rows, error, groupBy, sum, points, groupText } = useGuests();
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
