'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { Page, StaffTable } from '@/lib/staff-types';
import { AssistancePanel } from './AssistancePanel';
import { useStaff } from './StaffProvider';
import { guestLine, needsAttention, quietLine, stateChip, tableTasks } from './table-status';
import ui from '@/components/noi-bo/ui.module.css';
import styles from './tables.module.css';

// S03 · Bàn ăn. Dữ liệu từ StaffProvider (NV01 + SSE HT02), nên tự cập nhật khi khách gọi món,
// yêu cầu thanh toán hoặc gọi nhân viên. "Phiếu in chưa rõ" đọc thêm hàng đợi in (NV41).

type Filter = 'all' | 'todo' | 'empty';

/** Cột việc cần làm chỉ hiện 5 việc đầu, còn lại bấm Xem thêm (đỡ đẩy lưới bàn xuống quá xa). */
const JOB_LIMIT = 5;

export function TablesScreen() {
  const { tables, tablesLoaded, now, version } = useStaff();
  const [filter, setFilter] = useState<Filter>('all');
  const [unknownPrints, setUnknownPrints] = useState(0);
  const [allJobs, setAllJobs] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<Page<unknown>>('GET', '/staff/print-jobs?status=unknown&limit=100')
      .then((page) => {
        if (!cancelled) setUnknownPrints(page.items.length);
      })
      .catch(() => {
        /* không chặn màn bàn vì lỗi hàng đợi in */
      });
    return () => {
      cancelled = true;
    };
  }, [version]);

  const sum = (pick: (t: StaffTable) => number) => tables.reduce((n, t) => n + pick(t), 0);
  const inUse = tables.filter((t) => t.state !== 'empty');
  const empty = tables.length - inUse.length;
  const pending = sum((t) => t.pendingOrders);
  const paying = tables.filter((t) => t.paymentRequests > 0);
  const todo = tables.filter(needsAttention);

  const shown =
    filter === 'todo' ? todo : filter === 'empty' ? tables.filter((t) => t.state === 'empty') : tables;

  const jobs = [
    ...tables.flatMap((t) => {
      const href = `/nhan-vien/ban/${encodeURIComponent(t.code)}`;
      const list = [];
      if (t.pendingOrders)
        list.push({
          key: `${t.id}-o`,
          title: `${t.code} · Đơn mới`,
          text: `${t.pendingOrders} đơn đang chờ kiểm tra với bếp`,
          href: `/nhan-vien/don?ban=${encodeURIComponent(t.code)}`,
          action: 'Xem đơn cần duyệt',
        });
      if (t.paymentRequests)
        list.push({
          key: `${t.id}-p`,
          title: `${t.code} · Yêu cầu thanh toán`,
          text: 'Xử lý hết đơn và món trước khi chốt bill.',
          href: `${href}/bill`,
          action: 'Mở bill',
        });
      if (t.remainingPortions)
        list.push({
          key: `${t.id}-s`,
          title: `${t.code} · Món cần giao`,
          text: `${t.remainingPortions} phần đã duyệt chưa giao`,
          href: '/nhan-vien/giao-mon',
          action: 'Giao món',
        });
      if (t.hasNewGuestMessage)
        list.push({
          key: `${t.id}-c`,
          title: `${t.code} · Tin nhắn mới`,
          text: 'Khách vừa nhắn cho quầy',
          href: `${href}#chat`,
          action: 'Trả lời khách',
        });
      return list;
    }),
    ...(unknownPrints
      ? [
          {
            key: 'print',
            title: 'Máy in · Cần kiểm tra',
            text: `${unknownPrints} phiếu chưa rõ kết quả in`,
            href: '/nhan-vien/hang-doi-in',
            action: 'Mở hàng đợi in',
          },
        ]
      : []),
  ];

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
