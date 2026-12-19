'use client';

import { useTimes } from '@/controllers/manager/use-times';
import { Info } from 'lucide-react';
import Link from 'next/link';
import { dateTime } from '@/models/manager/bill-data';
import { PeriodPicker } from '@/views/manager/report/PeriodPicker';
import report from '@/views/manager/report/report.module.css';
import ui from '@/views/shared/ui.module.css';

// M11 · Thời gian dùng bàn: từ lúc bàn mở đến lúc đóng thực tế (không phải lúc khách bấm thanh toán).
// M13 · Thời gian chờ món: từ lúc nhân viên nhận đơn đến lần giao cuối của phần thực phục vụ, gộp theo món.

/** 2735 giây → "45 phút 35 giây"; 4000 → "1 giờ 06 phút". */
export function duration(seconds: number | null | undefined) {
  if (seconds == null) return '—';
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return `${h} giờ ${String(m).padStart(2, '0')} phút`;
  if (m) return `${m} phút ${String(s % 60).padStart(2, '0')} giây`;
  return `${s} giây`;
}

export function TimesScreen() {
  const { period, setPeriod, tab, setTab, visits, dishes, error, tableStats, dishStats, tableName, partial } =
    useTimes();
  return (
    <div className={ui.page}>
      <header className={ui.head}>
        <p className={ui.eyebrow}>BÁO CÁO</p>
        <h1>Thời gian phục vụ</h1>
        <p className={ui.sub}>Thời gian dùng bàn và thời gian chờ món · chỉ xem</p>
      </header>

      <PeriodPicker value={period} onChange={setPeriod} />

      <div className={ui.tabs} role="tablist" aria-label="Loại thời gian">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'table'}
          className={tab === 'table' ? ui.tabOn : ui.tab}
          onClick={() => setTab('table')}
        >
          Dùng bàn
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'dish'}
          className={tab === 'dish' ? ui.tabOn : ui.tab}
          onClick={() => setTab('dish')}
        >
          Chờ món
        </button>
      </div>

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}
      {partial ? (
        <p className={report.note}>
          Kỳ quá dài nên mới tải một phần dữ liệu; hãy chọn kỳ ngắn hơn để xem đủ.
        </p>
      ) : null}

      {tab === 'table' ? (
        <>
          <section className={report.tiles} aria-label="Thời gian dùng bàn" aria-busy={!visits}>
            <article className={`${ui.stat} ${ui.statLead}`}>
              <p>Trung bình mỗi lượt</p>
              <strong className="num">{visits ? duration(tableStats.avg) : '…'}</strong>
              <small>Tính trên lượt đã đóng bàn</small>
            </article>
            <article className={ui.stat}>
              <p>Lâu nhất</p>
              <strong className="num">{visits ? duration(tableStats.max) : '…'}</strong>
              <small>Một lượt trong kỳ</small>
            </article>
            <article className={ui.stat}>
              <p>Lượt đã đóng / đang mở</p>
              <strong className="num">{visits ? `${tableStats.closed} / ${tableStats.open}` : '…'}</strong>
              <small>Lượt đang mở chưa có thời gian</small>
            </article>
          </section>
          <section className={ui.box}>
            <h2 className={report.sectionTitle}>Các lượt trong kỳ</h2>
            {visits && visits.items.length ? (
              <div className={report.tableWrap}>
                <table className={report.table}>
                  <thead>
                    <tr>
                      <th>Bàn</th>
                      <th>Mở bàn</th>
                      <th>Đóng bàn</th>
                      <th className={report.r}>Khách</th>
                      <th className={report.r}>Thời gian</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...visits.items].reverse().map((v) => (
                      <tr key={v.id}>
                        <td>{tableName(v.diningTableId)}</td>
                        <td className="num">{dateTime(v.openedAt)}</td>
                        <td className="num">
                          {v.closedAt ? dateTime(v.closedAt) : <span className={report.muted}>Đang mở</span>}
                        </td>
                        <td className={`${report.r} num`}>{v.participants}</td>
                        <td className={`${report.r} num`}>{duration(v.tableSeconds)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className={report.note}>{visits ? 'Không có lượt nào trong kỳ này.' : 'Đang tải…'}</p>
            )}
          </section>
          <p className={`${ui.note} ${report.footNote}`}>
            <Info size={18} aria-hidden="true" />
            <span>
              Tính từ lúc nhân viên xác nhận mở bàn đến lúc bàn được đóng thực tế, không lấy lúc khách bấm
              thanh toán.
            </span>
          </p>
        </>
      ) : (
        <>
          <section className={report.tiles} aria-label="Thời gian chờ món" aria-busy={!dishes}>
            <article className={`${ui.stat} ${ui.statLead}`}>
              <p>Chờ trung bình</p>
              <strong className="num">{dishes ? duration(dishStats.overall) : '…'}</strong>
              <small>Bình quân theo số phần đã giao</small>
            </article>
            <article className={ui.stat}>
              <p>Dòng món đã đo</p>
              <strong className="num">{dishes ? dishStats.measured : '…'}</strong>
              <small>Có nhận đơn và có giao</small>
            </article>
            <article className={ui.stat}>
              <p>Chưa đủ dữ liệu</p>
              <strong className="num">{dishes ? dishStats.missing : '…'}</strong>
              <small>Chưa giao hoặc bị loại toàn bộ</small>
            </article>
          </section>
          <section className={ui.box}>
            <h2 className={report.sectionTitle}>Theo món · chờ lâu nhất ở trên</h2>
            {dishes && dishStats.list.length ? (
              <div className={report.tableWrap}>
                <table className={report.table}>
                  <thead>
                    <tr>
                      <th>Món</th>
                      <th className={report.r}>Lần gọi</th>
                      <th className={report.r}>Đã giao</th>
                      <th className={report.r}>Bị loại</th>
                      <th className={report.r}>Chờ trung bình</th>
                      <th className={report.r}>Lâu nhất</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dishStats.list.map((d) => (
                      <tr key={d.name}>
                        <td>{d.name}</td>
                        <td className={`${report.r} num`}>{d.orders}</td>
                        <td className={`${report.r} num`}>{d.served}</td>
                        <td className={`${report.r} num`}>{d.excluded || '—'}</td>
                        <td className={`${report.r} num`}>
                          {d.avg == null ? (
                            <span className={report.muted}>Chưa đủ dữ liệu</span>
                          ) : (
                            duration(d.avg)
                          )}
                        </td>
                        <td className={`${report.r} num`}>{duration(d.max)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className={report.note}>
                {dishes ? 'Không có món nào được gọi trong kỳ này.' : 'Đang tải…'}
              </p>
            )}
          </section>
          <p className={`${ui.note} ${report.footNote}`}>
            <Info size={18} aria-hidden="true" />
            <span>
              Đo từ lúc nhân viên nhận đơn đến lần giao cuối của phần thực phục vụ. Phần bị loại (hết món,
              khách hủy) không tính vào thời gian chờ. Xem nhanh từng bill ở{' '}
              <Link href="/quan-ly/bill">Bill & giao dịch</Link>.
            </span>
          </p>
        </>
      )}
    </div>
  );
}
