'use client';

import { Info } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { errorText } from '@/lib/api';
import type { DiningTable, DishWaitRow, TableTimeRow } from '@/lib/manager-types';
import { dateTime } from '../bill/bill-data';
import { fetchAll } from '@/lib/fetch-all';
import { periodQuery, validPeriod } from '../_report/period';
import { PeriodPicker } from '../_report/PeriodPicker';
import report from '../_report/report.module.css';
import { usePeriod } from '../_report/use-period';
import { useManager } from '../ManagerProvider';
import ui from '@/components/noi-bo/ui.module.css';

// M11 · Thời gian dùng bàn: từ lúc bàn mở đến lúc đóng thực tế (không phải lúc khách bấm thanh toán).
// M13 · Thời gian chờ món: từ lúc nhân viên nhận đơn đến lần giao cuối của phần thực phục vụ, gộp theo món.

type Tab = 'table' | 'dish';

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

type DishAgg = {
  name: string;
  orders: number;
  served: number;
  excluded: number;
  avg: number | null;
  max: number | null;
  missing: number;
};

export function TimesScreen() {
  const { handleAuthError } = useManager();
  const [period, setPeriod] = usePeriod('7');
  const [tab, setTab] = useState<Tab>('table');
  const [visits, setVisits] = useState<{ items: TableTimeRow[]; complete: boolean } | null>(null);
  const [dishes, setDishes] = useState<{ items: DishWaitRow[]; complete: boolean } | null>(null);
  const [tables, setTables] = useState<Map<string, DiningTable>>(new Map());
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetchAll<DiningTable>('/manager/tables')
      .then(({ items }) => !cancelled && setTables(new Map(items.map((t) => [t.id, t]))))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!validPeriod(period)) return;
    let cancelled = false;
    setVisits(null);
    setDishes(null);
    const q = periodQuery(period);
    fetchAll<TableTimeRow>('/manager/reports/table-times?' + q)
      .then((v) => {
        if (!cancelled) {
          setVisits(v);
          setError('');
        }
      })
      .catch((e) => !cancelled && !handleAuthError(e) && setError(errorText(e)));
    fetchAll<DishWaitRow>('/manager/reports/dish-wait-times?' + q)
      .then((d) => !cancelled && setDishes(d))
      .catch((e) => !cancelled && !handleAuthError(e) && setError(errorText(e)));
    return () => {
      cancelled = true;
    };
  }, [period, handleAuthError]);

  const tableStats = useMemo(() => {
    const closed = (visits?.items ?? []).filter((v) => v.tableSeconds != null);
    const total = closed.reduce((s, v) => s + (v.tableSeconds ?? 0), 0);
    return {
      closed: closed.length,
      open: (visits?.items.length ?? 0) - closed.length,
      avg: closed.length ? total / closed.length : null,
      max: closed.length ? Math.max(...closed.map((v) => v.tableSeconds ?? 0)) : null,
    };
  }, [visits]);

  const dishStats = useMemo(() => {
    const map = new Map<string, DishAgg & { weighted: number; weight: number }>();
    for (const r of dishes?.items ?? []) {
      const a =
        map.get(r.dishNameSnapshot) ??
        ({
          name: r.dishNameSnapshot,
          orders: 0,
          served: 0,
          excluded: 0,
          avg: null,
          max: null,
          missing: 0,
          weighted: 0,
          weight: 0,
        } as DishAgg & { weighted: number; weight: number });
      a.orders += 1;
      a.served += r.servedQuantity;
      a.excluded += r.excludedQuantity;
      if (r.waitSeconds == null) a.missing += 1;
      else {
        // Bình quân theo số phần đã giao: dòng gọi 5 phần nặng hơn dòng gọi 1 phần.
        const w = Math.max(1, r.servedQuantity);
        a.weighted += r.waitSeconds * w;
        a.weight += w;
        a.max = Math.max(a.max ?? 0, r.waitSeconds);
      }
      map.set(r.dishNameSnapshot, a);
    }
    const list: DishAgg[] = [...map.values()].map((a) => ({
      ...a,
      avg: a.weight ? a.weighted / a.weight : null,
    }));
    list.sort((x, y) => (y.avg ?? -1) - (x.avg ?? -1));
    const measured = (dishes?.items ?? []).filter((r) => r.waitSeconds != null);
    const w = measured.reduce((s, r) => s + Math.max(1, r.servedQuantity), 0);
    const overall = w
      ? measured.reduce((s, r) => s + (r.waitSeconds ?? 0) * Math.max(1, r.servedQuantity), 0) / w
      : null;
    return {
      list,
      overall,
      measured: measured.length,
      missing: (dishes?.items.length ?? 0) - measured.length,
    };
  }, [dishes]);

  const tableName = (id: string) => {
    const t = tables.get(id);
    return t ? `${t.code}${t.name && t.name !== t.code ? ' · ' + t.name : ''}` : 'Bàn';
  };
  const partial = (tab === 'table' ? visits : dishes)?.complete === false;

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
