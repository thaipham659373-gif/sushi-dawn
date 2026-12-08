'use client';

import { ArrowLeft, Info } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { vnd } from '@/lib/format';
import type {
  DiningTable,
  Employee,
  InvoiceAttachment,
  InvoiceDetail,
  Page,
  VisitHistory,
} from '@/lib/manager-types';
import { useManager } from '../ManagerProvider';
import ui from '@/components/noi-bo/ui.module.css';
import { groupLines, METHOD_LABEL } from '@/lib/bill';
import { dateTime, REFUND_LABEL, STATUS_LABEL } from './bill-data';
import styles from './detail.module.css';

// M08 · Chi tiết bill (chỉ xem): dòng tính tiền, khoản thu kèm lịch sử sửa, khoản hoàn, ảnh chứng từ (QL08,
// ảnh qua QL10). M12 · Lượt bàn của bill (QL09): mốc mở / đóng, gói, khách, diễn biến, đơn đã gọi.
// Tên nhân viên lấy từ danh sách tài khoản (QL27), mã bàn từ danh sách bàn (QL32).

const attachmentUrl = (id: string) => `/api/v1/manager/attachments/${id}/content`;
const minutesBetween = (a: string, b: string) =>
  Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 60000));

function Evidence({ items }: { items: InvoiceAttachment[] }) {
  if (!items.length) return null;
  return (
    <div className={styles.evidence}>
      <p>Ảnh chứng từ · bấm để phóng to</p>
      <div>
        {items.map((a) => (
          <a
            key={a.id}
            href={attachmentUrl(a.id)}
            target="_blank"
            rel="noreferrer"
            title={dateTime(a.uploadedAt)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={attachmentUrl(a.id)}
              alt={`Chứng từ tải lên ${dateTime(a.uploadedAt)}`}
              loading="lazy"
            />
          </a>
        ))}
      </div>
    </div>
  );
}

export function InvoiceDetailScreen({ invoiceId }: { invoiceId: string }) {
  const { handleAuthError } = useManager();
  const [data, setData] = useState<InvoiceDetail | null>(null);
  const [visit, setVisit] = useState<VisitHistory | null>(null);
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [staff, setStaff] = useState<Employee[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const detail = await api<InvoiceDetail>('GET', `/manager/invoices/${invoiceId}`);
        if (cancelled) return;
        setData(detail);
        const [v, t, s] = await Promise.all([
          api<VisitHistory>('GET', `/manager/visits/${detail.bill.visitId}`).catch(() => null),
          api<Page<DiningTable>>('GET', '/manager/tables?limit=100').catch(() => null),
          api<Page<Employee>>('GET', '/manager/employees?limit=100').catch(() => null),
        ]);
        if (cancelled) return;
        setVisit(v);
        setTables(t?.items ?? []);
        setStaff(s?.items ?? []);
      } catch (e) {
        if (!cancelled && !handleAuthError(e)) setError(errorText(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [invoiceId, handleAuthError]);

  const who = useMemo(() => {
    const map = new Map(staff.map((s) => [s.id, s.displayName]));
    return (id: string | null | undefined) => (id && map.get(id)) || 'Nhân viên';
  }, [staff]);

  const back = (
    <Link href="/quan-ly/bill" className={styles.back}>
      <ArrowLeft size={16} aria-hidden="true" />
      Bill & giao dịch
    </Link>
  );

  if (error)
    return (
      <div className={ui.page}>
        {back}
        <p className={ui.error} role="alert">
          {error}
        </p>
      </div>
    );
  if (!data)
    return (
      <div className={ui.page}>
        {back}
        <p className={ui.boxText}>Đang tải bill…</p>
      </div>
    );

  const { bill, refunds, corrections, attachments } = data;
  const applied = bill.payments.reduce((s, p) => s + Number(p.appliedAmountVnd), 0);
  const refunded = refunds.reduce((s, r) => s + Number(r.amountVnd), 0);
  const table = visit ? tables.find((t) => t.id === visit.visit.diningTableId) : undefined;
  const lines = groupLines(bill.items ?? []);
  const guest = bill.guestInfo;
  const tickets = (visit?.tickets ?? []).filter((t) => !t.invalidatedAt);
  const adults = tickets.filter((t) => t.ageCategory === 'adult').length;
  const children = tickets.length - adults;
  const orders = visit?.orders ?? [];
  const served = orders.reduce((s, o) => s + o.items.reduce((n, i) => n + i.served, 0), 0);

  // Diễn biến lượt theo thời gian.
  const events: { at: string; title: string; detail: string }[] = [];
  if (visit) {
    const v = visit.visit;
    const first = visit.tickets.filter((t) => Date.parse(t.joinedAt) - Date.parse(v.openedAt) < 60_000);
    events.push({
      at: v.openedAt,
      title: 'Mở lượt',
      detail: `Gói ${first[0]?.initialPackageMinutes ?? v.currentPackageMinutes} phút · ${first.filter((t) => t.ageCategory === 'adult').length} người lớn + ${first.filter((t) => t.ageCategory === 'child').length} trẻ em`,
    });
    for (const t of visit.tickets.filter((t) => Date.parse(t.joinedAt) - Date.parse(v.openedAt) >= 60_000))
      events.push({
        at: t.joinedAt,
        title: 'Thêm khách',
        detail: `Vé ${t.ticketNo} · ${t.ageCategory === 'adult' ? 'người lớn' : 'trẻ em'}`,
      });
    for (const c of visit.timeChanges)
      events.push({
        at: c.confirmedAt,
        title:
          c.changeKind === 'upgrade'
            ? `Nâng ${c.packageBefore} → ${c.packageAfter} phút`
            : `Gia hạn ${c.addedMinutes} phút`,
        detail: `Hạn gọi món ${dateTime(c.deadlineBefore).slice(11)} → ${dateTime(c.deadlineAfter).slice(11)} · ${who(c.staffId)}`,
      });
    for (const t of visit.tickets.filter(
      (t) => t.departedAt && (!v.closedAt || Date.parse(v.closedAt) - Date.parse(t.departedAt!) > 60_000),
    ))
      events.push({
        at: t.departedAt!,
        title: 'Khách rời',
        detail: `Vé ${t.ticketNo} · ${t.ageCategory === 'adult' ? 'người lớn' : 'trẻ em'}`,
      });
    if (bill.paidInFullAt)
      events.push({ at: bill.paidInFullAt, title: 'Thu đủ bill', detail: vnd(bill.totalDueVnd) });
    if (v.closedAt) events.push({ at: v.closedAt, title: 'Đóng lượt', detail: 'Các máy khách hết hiệu lực' });
  }
  events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  return (
    <div className={ui.page}>
      {back}
      <header className={ui.head}>
        <p className={ui.eyebrow}>BILL · CHỈ XEM</p>
        <div className={ui.headRow}>
          <div className={styles.titleBox}>
            <h1>Bill {table ? `· Bàn ${table.code}` : ''}</h1>
            <p className={`${styles.code} num`}>{bill.invoiceCode}</p>
            <p className={ui.sub}>
              {visit ? `Lượt mở ${dateTime(visit.visit.openedAt)}` : 'Đang tải lượt…'}
              {visit?.visit.policySnapshot?.name
                ? ` · Chính sách lúc mở: ${visit.visit.policySnapshot.name}`
                : ''}
            </p>
          </div>
          <span className={`${ui.chip} ${bill.status === 'paid' ? ui.green : ui.amber}`}>
            <i aria-hidden="true" />
            {STATUS_LABEL[bill.status] ?? bill.status}
          </span>
        </div>
      </header>

      <section className={ui.stats} aria-label="Tiền của bill">
        <article className={`${ui.stat} ${ui.statLead}`}>
          <p>Tổng phải trả</p>
          <strong className="num">{vnd(bill.totalDueVnd)}</strong>
          <small>{lines.length} loại khoản</small>
        </article>
        <article className={ui.stat}>
          <p>Đã thu áp dụng bill</p>
          <strong className="num">{vnd(applied)}</strong>
          <small>{bill.payments.length} khoản thu</small>
        </article>
        <article className={ui.stat}>
          <p>Còn thiếu</p>
          <strong className="num">{vnd(bill.remainingVnd ?? 0)}</strong>
          <small>{bill.paidInFullAt ? `Thu đủ ${dateTime(bill.paidInFullAt)}` : 'Chưa thu đủ'}</small>
        </article>
        <article className={ui.stat}>
          <p>Đã hoàn khách</p>
          <strong className="num">{vnd(refunded)}</strong>
          <small>{refunds.length ? `${refunds.length} khoản hoàn` : 'Không có'}</small>
        </article>
      </section>

      <div className={styles.columns}>
        <div className={styles.main}>
          <section className={ui.box}>
            <h2>Các khoản tính tiền</h2>
            <dl className={styles.lines}>
              {lines.map((l) => (
                <div key={l.label}>
                  <dt>
                    {l.label}
                    {l.count > 1 ? ` × ${l.count}` : ''}
                  </dt>
                  <dd className="num">{vnd(l.total)}</dd>
                </div>
              ))}
              <div className={styles.total}>
                <dt>Tổng thanh toán</dt>
                <dd className="num">{vnd(bill.totalDueVnd)}</dd>
              </div>
            </dl>
            <p className={styles.small}>
              {guest?.name
                ? `Khách trên bill: ${guest.name}${guest.phoneNumber ? ' · ' + guest.phoneNumber : ''}`
                : `Khách trên bill: ${guest?.count ?? 0} số điện thoại`}
              {' · '}Buffet không có khoản món hoặc phí tính riêng.
            </p>
          </section>

          <section className={ui.box}>
            <h2>Giao dịch nhận tiền</h2>
            {!bill.payments.length ? <p className={styles.none}>Chưa có khoản thu nào.</p> : null}
            {bill.payments.map((p, i) => {
              const fixes = corrections
                .filter((c) => c.paymentId === p.id)
                .sort((a, b) => a.correctionNo - b.correctionNo);
              const back = refunds.filter((r) => r.paymentId === p.id);
              return (
                <article key={p.id} className={styles.payment}>
                  <div className={styles.paymentHead}>
                    <h3>
                      Khoản {i + 1} · {METHOD_LABEL[p.method] ?? p.method}
                    </h3>
                    <span>{dateTime(p.actualReceivedAt)}</span>
                  </div>
                  <dl className={styles.rows}>
                    <div>
                      <dt>Nhận thực tế</dt>
                      <dd className="num">{vnd(p.receivedAmountVnd)}</dd>
                    </div>
                    {p.method === 'cash' ? (
                      <div>
                        <dt>Tiền thừa trả khách</dt>
                        <dd className="num">{vnd(p.cashChangeVnd)}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt>Áp dụng vào bill</dt>
                      <dd className="num">{vnd(p.appliedAmountVnd)}</dd>
                    </div>
                  </dl>

                  {fixes.length ? (
                    <div className={styles.history}>
                      <p>Lịch sử sửa sai · giữ nguyên khoản gốc</p>
                      <ul>
                        {fixes.map((c) => (
                          <li key={c.id}>
                            <b>
                              Sửa lần {c.correctionNo} · {dateTime(c.recordedAt)} · {who(c.staffId)}
                            </b>
                            <span className="num">
                              Nhận {vnd(c.receivedBeforeVnd)} → {vnd(c.receivedAfterVnd)}
                              {c.changeBeforeVnd !== c.changeAfterVnd
                                ? ` · Tiền thừa ${vnd(c.changeBeforeVnd)} → ${vnd(c.changeAfterVnd)}`
                                : ''}
                              {c.appliedBeforeVnd !== c.appliedAfterVnd
                                ? ` · Áp dụng ${vnd(c.appliedBeforeVnd)} → ${vnd(c.appliedAfterVnd)}`
                                : ''}
                            </span>
                            <span>Lý do: {c.reason}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {back.map((r) => (
                    <div key={r.id} className={styles.refund}>
                      <p>
                        <b>{REFUND_LABEL[r.refundKind] ?? 'Hoàn tiền'}</b> · {vnd(r.amountVnd)} ·{' '}
                        {METHOD_LABEL[r.method] ?? r.method}
                      </p>
                      <span>
                        {dateTime(r.actualRefundedAt)} · {who(r.refundedBy)}
                        {r.bankTransactionReference ? ` · Mã GD ${r.bankTransactionReference}` : ''}
                      </span>
                      <span>Lý do: {r.reason}</span>
                      <Evidence items={attachments.filter((a) => a.refundId === r.id)} />
                    </div>
                  ))}

                  <Evidence items={attachments.filter((a) => a.paymentId === p.id)} />
                </article>
              );
            })}
            <p className={styles.small}>
              Ảnh chứng từ không tự xác minh chuyển khoản; nhân viên đã kiểm tra tiền vào tài khoản quán trước
              khi xác nhận.
            </p>
          </section>
        </div>

        <aside className={styles.side}>
          <section className={ui.box}>
            <h2>Lượt bàn</h2>
            {!visit ? (
              <p className={ui.boxText}>Đang tải…</p>
            ) : (
              <>
                <dl className={styles.rows}>
                  <div>
                    <dt>Bàn</dt>
                    <dd>{table ? `${table.code} · ${table.name}` : '—'}</dd>
                  </div>
                  <div>
                    <dt>Khách đã tham gia</dt>
                    <dd>
                      {tickets.length} người · {adults} lớn, {children} trẻ
                    </dd>
                  </div>
                  <div>
                    <dt>Thời gian dùng bàn</dt>
                    <dd>
                      {visit.visit.closedAt
                        ? `${minutesBetween(visit.visit.openedAt, visit.visit.closedAt)} phút`
                        : 'Đang mở'}
                    </dd>
                  </div>
                  <div>
                    <dt>Gói cuối · hạn gọi món</dt>
                    <dd>
                      {visit.visit.currentPackageMinutes} phút ·{' '}
                      {dateTime(visit.visit.orderDeadline).slice(11)}
                    </dd>
                  </div>
                  <div>
                    <dt>Ưu đãi lễ lúc mở</dt>
                    <dd>{visit.visit.holidayEligibleAtOpen ? 'Có' : 'Không'}</dd>
                  </div>
                </dl>
                <h3 className={styles.subTitle}>Diễn biến lượt</h3>
                <ol className={styles.timeline}>
                  {events.map((e, i) => (
                    <li key={i}>
                      <span className="num">{dateTime(e.at).slice(11)}</span>
                      <div>
                        <b>{e.title}</b>
                        <small>{e.detail}</small>
                      </div>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </section>

          {visit ? (
            <section className={ui.box}>
              <h2>Đơn đã gọi</h2>
              <p className={ui.boxText}>
                {orders.length} đơn · {served} phần đã giao
              </p>
              {orders.length ? (
                <details className={styles.orders}>
                  <summary>Xem các món</summary>
                  <ul>
                    {orders.map((o) =>
                      o.items.map((it) => (
                        <li key={it.id}>
                          <span>
                            {it.dishNameSnapshot} <small>· {it.portionSpecSnapshot}</small>
                          </span>
                          <span className="num">
                            {o.status === 'rejected' || o.status === 'cancelled'
                              ? o.status === 'rejected'
                                ? 'Từ chối'
                                : 'Đã hủy'
                              : `${it.served}/${it.approvedQuantity ?? it.requestedQuantity} phần`}
                          </span>
                        </li>
                      )),
                    )}
                  </ul>
                </details>
              ) : null}
            </section>
          ) : null}

          <p className={ui.note}>
            <Info size={18} aria-hidden="true" />
            Quản lý chỉ xem bill. Thu, hoàn tiền, sửa khoản hay in lại phiếu do nhân viên làm ở web nhân viên.
          </p>
        </aside>
      </div>
    </div>
  );
}
