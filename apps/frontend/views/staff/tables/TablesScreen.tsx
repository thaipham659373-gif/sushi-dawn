'use client';

import { useTables } from '@/controllers/staff/use-tables';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { StaffTable } from '@/models/types/staff';
import { AssistancePanel } from '@/views/staff/tables/AssistancePanel';
import { guestLine, quietLine, stateChip, tableTasks } from '@/views/staff/shared/table-status';
import ui from '@/views/shared/ui.module.css';
import styles from '@/views/staff/tables/tables.module.css';

// S03 · Bàn ăn. Dữ liệu từ StaffProvider (NV01 + SSE HT02), nên tự cập nhật khi khách gọi món,
// yêu cầu thanh toán hoặc gọi nhân viên. "Phiếu in chưa rõ" đọc thêm hàng đợi in (NV41).
/** Cột việc cần làm chỉ hiện 5 việc đầu, còn lại bấm Xem thêm (đỡ đẩy lưới bàn xuống quá xa). */
const JOB_LIMIT = 5;

export function TablesScreen() {
  const {
    tables,
    tablesLoaded,
    now,
    filter,
    setFilter,
    unknownPrints,
    allJobs,
    setAllJobs,
    inUse,
    empty,
    pending,
    paying,
    todo,
    shown,
    jobs,
  } = useTables();
  return (
    <div className={ui.page}>
      <header className={ui.head}>
        <p className={ui.eyebrow}>PHỤC VỤ &amp; VẬN HÀNH</p>
        <h1>Bàn ăn</h1>
        <p className={ui.sub}>{tables.length} bàn · Chọn bàn cần xử lý trong ca</p>
      </header>

      <section className={`${ui.stats} stagger`} aria-label="Tổng quan ca">
        <article className={`${ui.stat} ${ui.statLead}`}>
          <p>Bàn đang dùng</p>
          <strong className="num">
            {inUse.length} / {tables.length}
          </strong>
          <small>{empty ? `${empty} bàn trống` : 'Không còn bàn trống'}</small>
        </article>
        <article className={ui.stat}>
          <p>Đơn chờ duyệt</p>
          <strong className="num">{pending}</strong>
          <small>{pending ? 'Kiểm tra khả năng phục vụ' : 'Không có đơn chờ'}</small>
        </article>
        <article className={ui.stat}>
          <p>Yêu cầu thanh toán</p>
          <strong className="num">{paying.length}</strong>
          <small>
            {paying.length ? paying.map((t) => t.code).join(', ') + ' đã gửi' : 'Chưa có bàn yêu cầu'}
          </small>
        </article>
        <article className={ui.stat}>
          <p>Phiếu in chưa rõ</p>
          <strong className="num">{unknownPrints}</strong>
          <small>{unknownPrints ? 'Kiểm tra giấy trước khi in lại' : 'Không có phiếu cần kiểm tra'}</small>
        </article>
      </section>

      <div className={ui.tabs} role="group" aria-label="Lọc bàn">
        {(
          [
            ['all', 'Tất cả', tables.length],
            ['todo', 'Cần xử lý', todo.length],
            ['empty', 'Trống', empty],
          ] as const
        ).map(([value, label, count]) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            className={filter === value ? ui.tabOn : ui.tab}
            onClick={() => setFilter(value)}
          >
            {label}
            <span className="num">{count}</span>
          </button>
        ))}
      </div>

      <AssistancePanel />

      <div className={styles.layout}>
        <section className={`${styles.grid} stagger`} aria-label="Danh sách bàn" aria-busy={!tablesLoaded}>
          {!tablesLoaded ? (
            <p className={styles.empty}>Đang tải danh sách bàn…</p>
          ) : shown.length === 0 ? (
            <p className={styles.empty}>
              {filter === 'todo'
                ? 'Không có bàn nào cần xử lý.'
                : filter === 'empty'
                  ? 'Không còn bàn trống.'
                  : 'Chưa có bàn nào. Quản lý cần tạo bàn trước.'}
            </p>
          ) : (
            shown.map((table) => <TableCard key={table.id} table={table} now={now} />)
          )}
        </section>

        <aside className={styles.todo} aria-labelledby="sd-todo-title">
          <header>
            <h2 id="sd-todo-title">Cần bạn xử lý</h2>
            <span className={`${styles.todoCount} num`}>{jobs.length}</span>
          </header>
          {jobs.length === 0 ? (
            <p className={styles.todoEmpty}>Chưa có việc cần xử lý.</p>
          ) : (
            <ul className="stagger">
              {(allJobs ? jobs : jobs.slice(0, JOB_LIMIT)).map((job) => (
                <li key={job.key}>
                  <p className={styles.todoTitle}>{job.title}</p>
                  <p className={styles.todoText}>{job.text}</p>
                  <Link href={job.href} className={styles.todoLink}>
                    {job.action}
                    <ArrowRight size={17} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {jobs.length > JOB_LIMIT ? (
            <button type="button" className={styles.more} onClick={() => setAllJobs((v) => !v)}>
              {allJobs ? 'Thu gọn' : `Xem thêm ${jobs.length - JOB_LIMIT} việc`}
            </button>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function TableCard({ table, now }: { table: StaffTable; now: number }) {
  const chip = stateChip(table, now);
  const tasks = tableTasks(table);
  const href = `/nhan-vien/ban/${encodeURIComponent(table.code)}`;
  return (
    <article className={`${styles.card} ${tasks.length ? styles.cardHot : ''}`}>
      <header className={styles.cardHead}>
        <span className={styles.code}>{table.code}</span>
        <span className={`${ui.chip} ${ui[chip.tone]}`}>
          <i aria-hidden="true" />
          {chip.text}
        </span>
      </header>
      {table.state === 'empty' ? (
        <p className={styles.line}>{quietLine(table)}</p>
      ) : (
        <>
          <p className={styles.line}>{guestLine(table)}</p>
          <p className={tasks.length ? styles.tasks : styles.quiet}>
            {tasks.length ? tasks.join(' · ') : quietLine(table)}
          </p>
        </>
      )}
      <div className={styles.cardActions}>
        {table.state === 'empty' ? (
          <Link href={`${href}/mo-luot`} className="btn">
            <ArrowRight size={17} aria-hidden="true" />
            Mở lượt
          </Link>
        ) : (
          <Link href={href} className="btn">
            <ArrowRight size={17} aria-hidden="true" />
            Xem bàn
          </Link>
        )}
      </div>
    </article>
  );
}
