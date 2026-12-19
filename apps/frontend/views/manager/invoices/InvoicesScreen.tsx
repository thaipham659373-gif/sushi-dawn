'use client';

import { Period, useInvoices } from '@/controllers/manager/use-invoices';
import { ChevronRight, Info, Search } from 'lucide-react';
import Link from 'next/link';
import { vnd } from '@/views/shared/format';
import ui from '@/views/shared/ui.module.css';
import { businessDate, dateTime, dayLabel, shortInvoice, STATUS_LABEL } from '@/models/manager/bill-data';
import styles from '@/views/manager/invoices/invoices.module.css';

// M07 · Bill & giao dịch (chỉ xem): tìm theo mã bill, chọn kỳ theo ngày kinh doanh (09:00 → 09:00 hôm sau),
// lọc trạng thái. Bấm một bill để xem dòng tính tiền, khoản thu, sửa, hoàn và ảnh chứng từ.
// Quản lý không thu, hoàn hay sửa tiền ở đây: việc đó do nhân viên làm.
const PERIODS: { key: Period; label: string }[] = [
  { key: 'today', label: 'Hôm nay' },
  { key: '7', label: '7 ngày' },
  { key: '30', label: '30 ngày' },
  { key: 'custom', label: 'Tùy chọn' },
];

export function InvoicesScreen() {
  const {
    period,
    setPeriod,
    customFrom,
    setCustomFrom,
    customTo,
    setCustomTo,
    status,
    setStatus,
    searchInput,
    setSearchInput,
    search,
    items,
    nextCursor,
    error,
    from,
    to,
    badRange,
    loadMore,
    summary,
  } = useInvoices();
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
