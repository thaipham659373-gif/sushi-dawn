'use client';

import { ArrowLeft, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { clock, minutesLeft, vnd } from '@/lib/format';
import type { StaffInvoice, StaffTable, Ticket, VisitDetail } from '@/lib/staff-types';
import { AssistancePanel } from '../../AssistancePanel';
import { ChatBox } from './ChatBox';
import { TableHead } from './TableHead';
import { TableOrders } from './TableOrders';
import { useStaff } from '../../StaffProvider';
import { quietLine, stateChip, tableTasks } from '../../table-status';
import ui from '@/components/noi-bo/ui.module.css';
import styles from './table.module.css';

// S05 · Chi tiết bàn (tổng quan lượt). Dữ liệu: dòng bàn trong NV01 (từ StaffProvider),
// NV04 (vé khách, chính sách chụp lúc mở) và NV31 (tạm tính/bill). Tự tải lại khi SSE báo bàn đổi.
// Có thêm đơn của bàn (NV17) và chat với khách (NV47–48). Khách & thời gian, Thiết bị, Bill làm ở đợt sau.

export function TableScreen({ code }: { code: string }) {
  const { tables, tablesLoaded, now, version } = useStaff();
  const table = tables.find((t) => t.code === code);
  const visitId = table?.visitId ?? null;
  const [detail, setDetail] = useState<VisitDetail | null>(null);
  const [invoice, setInvoice] = useState<StaffInvoice | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!visitId) return;
    try {
      const [d, inv] = await Promise.all([
        api<VisitDetail>('GET', `/staff/visits/${visitId}`),
        api<StaffInvoice>('GET', `/staff/visits/${visitId}/invoice`).catch(() => null),
      ]);
      setDetail(d);
      setInvoice(inv);
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [visitId]);

  useEffect(() => {
    setDetail(null);
    setInvoice(null);
  }, [visitId]);
  useEffect(() => {
    void load();
  }, [load, version]);

  const back = (
    <Link href="/nhan-vien" className={ui.back}>
      <ArrowLeft size={16} aria-hidden="true" />
      Bàn ăn
    </Link>
  );

  if (!tablesLoaded) return <p className={styles.loading}>Đang tải bàn {code}…</p>;
  if (!table)
    return (
      <div className={ui.page}>
        {back}
        <div className={ui.box}>
          <h2>Không thấy bàn {code}</h2>
          <p className={ui.boxText}>Bàn có thể đã ngừng dùng. Quay lại danh sách để chọn bàn khác.</p>
        </div>
      </div>
    );

  const chip = stateChip(table, now);

  if (table.state === 'empty')
    return (
      <div className={ui.page}>
        {back}
        <header className={`${ui.head} ${ui.headRow}`}>
          <div>
            <p className={ui.eyebrow}>PHỤC VỤ &amp; VẬN HÀNH</p>
            <h1>Bàn {table.code}</h1>
            <p className={ui.sub}>{quietLine(table)}</p>
          </div>
          <span className={`${ui.chip} ${ui[chip.tone]}`}>
            <i aria-hidden="true" />
            {chip.text}
          </span>
        </header>
        <div className={`${ui.box} ${styles.emptyBox}`}>
          <div>
            <h2>Bàn đang trống</h2>
            <p className={ui.boxText}>
              Mở lượt khi khách ngồi vào bàn. Đồng hồ buffet bắt đầu ngay lúc xác nhận.
            </p>
          </div>
          <Link href={`/nhan-vien/ban/${encodeURIComponent(table.code)}/mo-luot`} className="btn">
            <ArrowRight size={18} aria-hidden="true" />
            Mở lượt {table.code}
          </Link>
        </div>
      </div>
    );

  return (
    <div className={ui.page}>
      <TableHead
        table={table}
        title={`Bàn ${table.code}`}
        sub={
          <>
            {table.openedAt ? `Mở lúc ${clock(table.openedAt)}` : 'Đang phục vụ'}
            {table.orderDeadline ? ` · Hết giờ gọi món ${clock(table.orderDeadline)}` : ''}
          </>
        }
      />

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}

      <section className={ui.stats} aria-label="Tổng quan lượt">
        <TimeStat table={table} now={now} />
        <GuestStat table={table} tickets={detail?.tickets} />
        <Link
          href={`/nhan-vien/ban/${encodeURIComponent(table.code)}/thiet-bi`}
          className={`${ui.stat} ${styles.statLink}`}
        >
          <p>Máy đang dùng</p>
          <strong className="num">{table.deviceCount}</strong>
          <small>Không giới hạn theo số khách · Xem máy</small>
        </Link>
        <BillStat invoice={invoice} />
      </section>

      <AssistancePanel visitId={table.visitId ?? undefined} />

      <div className={styles.columns}>
        <PackageBox table={table} detail={detail} />
        <TodoBox table={table} />
      </div>

      {table.visitId ? (
        <div className={styles.columns}>
          <TableOrders visitId={table.visitId} code={table.code} />
          <ChatBox visitId={table.visitId} lastMessageAt={table.chatLastMessageAt} />
        </div>
      ) : null}

      <TicketsBox tickets={detail?.tickets} />
    </div>
  );
}

function TimeStat({ table, now }: { table: StaffTable; now: number }) {
  const deadline = table.orderDeadline;
  const locked = table.state === 'checkout' || table.state === 'paid';
  const left = deadline ? minutesLeft(deadline, Math.max(now, Date.now())) : 0;
  return (
    <article className={`${ui.stat} ${ui.statLead}`}>
      <p>Thời gian gọi còn</p>
      <strong className="num">{locked ? 'Đã khóa' : left > 0 ? `${left} phút` : 'Hết giờ'}</strong>
      <small>
        {locked
          ? 'Bill đã chốt, khách không gọi thêm'
          : left > 0
            ? `Đến ${deadline ? clock(deadline) : ''} · Không tạm dừng đồng hồ`
            : `Hết giờ gọi món lúc ${deadline ? clock(deadline) : ''}`}
      </small>
    </article>
  );
}

function GuestStat({ table, tickets }: { table: StaffTable; tickets?: Ticket[] }) {
  const valid = (tickets ?? []).filter((t) => !t.invalidatedAt);
  const staying = valid.filter((t) => !t.departedAt);
  const adults = staying.filter((t) => t.ageCategory === 'adult').length;
  const children = staying.length - adults;
  const left = valid.length - staying.length;
  return (
    <article className={ui.stat}>
      <p>Khách đang dùng</p>
      <strong className="num">{table.remainingGuests}</strong>
      <small>
        {tickets
          ? `${adults} người lớn · ${children} trẻ em${left ? ` · ${left} đã rời` : ''}`
          : `${table.participants} khách đã vào bàn`}
      </small>
    </article>
  );
}

function BillStat({ invoice }: { invoice: StaffInvoice | null }) {
  if (!invoice)
    return (
      <article className={ui.stat}>
        <p>Tạm tính</p>
        <strong>—</strong>
        <small>Đang tải…</small>
      </article>
    );
  if (invoice.status === 'draft')
    return (
      <article className={ui.stat}>
        <p>Tạm tính</p>
        <strong className="num">{vnd(invoice.total ?? 0)}</strong>
        <small>Chưa chốt bill</small>
      </article>
    );
  const remaining = Number(invoice.remainingVnd ?? 0);
  return (
    <article className={ui.stat}>
      <p>{invoice.status === 'paid' ? 'Đã thu' : 'Tổng bill'}</p>
      <strong className="num">{vnd(invoice.totalDueVnd ?? 0)}</strong>
      <small>
        {invoice.status === 'paid'
          ? 'Đã thu đủ'
          : remaining > 0
            ? `Còn thiếu ${vnd(remaining)}`
            : 'Đã chốt bill'}
      </small>
    </article>
  );
}

function PackageBox({ table, detail }: { table: StaffTable; detail: VisitDetail | null }) {
  const minutes = detail?.visit.currentPackageMinutes ?? table.currentPackageMinutes;
  const rates = detail?.visit.policySnapshot?.rates ?? [];
  const price = (age: 'adult' | 'child') =>
    rates.find((r) => r.rateKind === 'package' && r.ageCategory === age && r.durationMinutes === minutes)
      ?.amountVnd;
  const adult = price('adult');
  const child = price('child');
  return (
    <section className={ui.box}>
      <h2>Gói {minutes ?? '—'} phút</h2>
      <p className={`${ui.boxText} num`}>
        {adult || child
          ? [adult ? `${vnd(adult)} / người lớn` : null, child ? `${vnd(child)} / trẻ em` : null]
              .filter(Boolean)
              .join(' · ')
          : 'Đang tải giá…'}
      </p>
      {detail?.visit.holidayEligibleAtOpen ? (
        <p className={styles.badgeLine}>Có ưu đãi ngày lễ lúc mở lượt</p>
      ) : null}
      <p className={styles.rule}>
        Giữ chính sách lúc mở lượt; giá quản lý đổi sau không áp vào bàn đang dùng. Chỉ nâng 60 → 90 phút
        trước khi hết giờ và trước lần gia hạn đầu tiên.
      </p>
      {table.state === 'serving' || table.state === 'expired' ? (
        <p className={styles.todoLinks}>
          <Link
            href={`/nhan-vien/ban/${encodeURIComponent(table.code)}/khach-thoi-gian`}
            className="btn btn-ghost"
          >
            Thêm khách · Nâng gói · Gia hạn
          </Link>
        </p>
      ) : null}
    </section>
  );
}

function TodoBox({ table }: { table: StaffTable }) {
  const tasks = tableTasks(table);
  return (
    <section className={ui.box}>
      <h2>Cần xử lý</h2>
      {tasks.length ? (
        <ul className={styles.todo}>
          {tasks.map((task) => (
            <li key={task}>{task}</li>
          ))}
        </ul>
      ) : null}
      {tasks.length ? (
        <p className={styles.todoLinks}>
          {table.pendingOrders ? (
            <Link href={`/nhan-vien/don?ban=${encodeURIComponent(table.code)}`} className="btn">
              <ArrowRight size={17} aria-hidden="true" />
              Duyệt đơn
            </Link>
          ) : null}
          {table.remainingPortions ? (
            <Link href="/nhan-vien/giao-mon" className="btn btn-ghost">
              Giao món
            </Link>
          ) : null}
          {table.hasNewGuestMessage ? (
            <a href="#chat" className="btn btn-ghost">
              Xem tin nhắn
            </a>
          ) : null}
        </p>
      ) : (
        <p className={ui.boxText}>{quietLine(table)}. Chưa có việc gấp ở bàn này.</p>
      )}
      {table.paymentRequests ? (
        <p className={styles.rule}>
          Yêu cầu thanh toán chỉ báo nhân viên; xử lý hết đơn và món trước khi chốt bill.
        </p>
      ) : null}
    </section>
  );
}

function TicketsBox({ tickets }: { tickets?: Ticket[] }) {
  if (!tickets) return null;
  const valid = tickets.filter((t) => !t.invalidatedAt);
  return (
    <section className={`${ui.box} ${styles.tickets}`}>
      <h2>Khách trong lượt</h2>
      <p className={ui.boxText}>Mỗi khách một vé. Khách rời sớm vẫn giữ đủ tiền vé đã dùng.</p>
      <ul>
        {valid.map((ticket) => (
          <li key={ticket.id}>
            <span className={`${styles.ticketNo} num`}>Vé {ticket.ticketNo}</span>
            <span>{ticket.ageCategory === 'adult' ? 'Người lớn' : 'Trẻ em'}</span>
            <span className={`${styles.ticketTime} num`}>Vào {clock(ticket.joinedAt)}</span>
            <span className={ticket.departedAt ? styles.departed : styles.staying}>
              {ticket.departedAt ? `Đã rời ${clock(ticket.departedAt)}` : 'Đang dùng'}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
