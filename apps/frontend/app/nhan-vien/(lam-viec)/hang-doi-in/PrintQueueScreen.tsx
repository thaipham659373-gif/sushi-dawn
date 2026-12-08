'use client';

import { Info } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { clock, vnd } from '@/lib/format';
import type { Page, PrintJob, PrintJobDetail, PrintJobStatus } from '@/lib/staff-types';
import { DOC_LABEL } from '../bill-utils';
import { ReasonInput } from '../ReasonInput';
import { useStaff } from '../StaffProvider';
import type { Tone } from '../table-status';
import ui from '@/components/noi-bo/ui.module.css';
import { useCommand } from '../use-command';
import styles from './print.module.css';

// Hàng đợi in (NV41–NV44). Một máy in LAN dùng chung cho phiếu bếp và bill; hiện là máy giả lập nên phiếu nằm
// "Chờ in" cho tới khi có chương trình in (print agent) lấy phiếu. Việc in có trạng thái riêng:
// in không có nghĩa đã giao món hay đã nhận tiền. Phiếu "Chưa rõ kết quả" phải kiểm tra giấy (NV44) trước,
// không in lặp mù quáng. In lại (NV43) tạo phiếu mới có nhãn in lại, người, giờ, lý do.

type Filter = 'all' | 'waiting' | 'unknown' | 'failed' | 'printed';
const STATUS: Record<PrintJobStatus, { text: string; tone: Tone }> = {
  pending: { text: 'Chờ tạo', tone: 'gray' },
  queued: { text: 'Chờ in', tone: 'blue' },
  claimed: { text: 'Máy đang nhận', tone: 'blue' },
  sending: { text: 'Đang gửi', tone: 'blue' },
  printed: { text: 'Đã in', tone: 'green' },
  failed: { text: 'Lỗi', tone: 'red' },
  unknown: { text: 'Chưa rõ kết quả', tone: 'amber' },
};
const WAITING: PrintJobStatus[] = ['pending', 'queued', 'claimed', 'sending'];
const matches = (job: PrintJob, f: Filter) =>
  f === 'all' ||
  (f === 'waiting'
    ? WAITING.includes(job.status)
    : f === 'unknown'
      ? job.status === 'unknown'
      : f === 'failed'
        ? job.status === 'failed'
        : job.status === 'printed');

export function PrintQueueScreen() {
  const { version } = useStaff();
  const [jobs, setJobs] = useState<PrintJob[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const page = await api<Page<PrintJob>>('GET', '/staff/print-jobs?limit=100');
      setJobs(page.items);
      setCursor(page.nextCursor);
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load, version]);
  useEffect(() => {
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const more = async () => {
    if (!cursor) return;
    const page = await api<Page<PrintJob>>(
      'GET',
      `/staff/print-jobs?limit=100&cursor=${encodeURIComponent(cursor)}`,
    );
    setJobs((list) => [...(list ?? []), ...page.items]);
    setCursor(page.nextCursor);
  };

  const all = jobs ?? [];
  const count = (f: Filter) => all.filter((j) => matches(j, f)).length;
  const shown = all.filter((j) => matches(j, filter));

  return (
    <div className={ui.page}>
      <header className={`${ui.head} ${ui.headRow}`}>
        <div>
          <p className={ui.eyebrow}>PHỤC VỤ &amp; VẬN HÀNH</p>
          <h1>Hàng đợi in</h1>
          <p className={ui.sub}>Phiếu bếp, phiếu tạm tính kèm QR và bill dùng chung một máy in</p>
        </div>
        {count('unknown') ? (
          <span className={`${ui.chip} ${ui.amber}`}>
            <i aria-hidden="true" />
            {count('unknown')} phiếu chưa rõ
          </span>
        ) : null}
      </header>
      <p className={ui.note}>
        <Info size={17} aria-hidden="true" />
        Máy in đang chạy giả lập (BEP-01): phiếu nằm ở "Chờ in" vì chưa có chương trình in thật lấy phiếu.
        Phiếu "Chưa rõ kết quả" thì kiểm tra giấy trước rồi mới in lại.
      </p>

      <div className={ui.tabs} role="group" aria-label="Lọc phiếu">
        {(
          [
            ['all', 'Tất cả'],
            ['waiting', 'Chờ in'],
            ['unknown', 'Chưa rõ'],
            ['failed', 'Lỗi'],
            ['printed', 'Đã in'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            className={filter === value ? ui.tabOn : ui.tab}
            onClick={() => setFilter(value)}
          >
            {label}
            <span className="num">{count(value)}</span>
          </button>
        ))}
      </div>

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}

      <section className={`${styles.list} stagger`} aria-busy={jobs === null}>
        {jobs === null ? (
          <p className={styles.empty}>Đang tải…</p>
        ) : shown.length === 0 ? (
          <p className={styles.empty}>Không có phiếu nào trong nhóm này.</p>
        ) : (
          shown.map((job) => (
            <JobRow
              key={job.id}
              job={job}
              open={openId === job.id}
              onToggle={() => setOpenId(openId === job.id ? null : job.id)}
              onChanged={load}
            />
          ))
        )}
      </section>
      {cursor ? (
        <button type="button" className={`btn btn-ghost ${styles.more}`} onClick={() => void more()}>
          Xem thêm phiếu cũ
        </button>
      ) : null}
    </div>
  );
}

function JobRow({
  job,
  open,
  onToggle,
  onChanged,
}: {
  job: PrintJob;
  open: boolean;
  onToggle: () => void;
  onChanged: () => Promise<void>;
}) {
  const status = STATUS[job.status] ?? { text: job.status, tone: 'gray' as Tone };
  return (
    <div className={styles.item}>
      <div className={styles.row}>
        <span className={styles.type}>
          {DOC_LABEL[job.documentType] ?? job.documentType}
          {job.isReprint ? <small className={styles.reprint}>In lại</small> : null}
        </span>
        <span className="num">{clock(job.createdAt)}</span>
        <span>
          {job.orderId ? (
            <Link href={`/nhan-vien/don/${job.orderId}`}>Xem đơn</Link>
          ) : job.invoiceRevision ? (
            `Bill bản ${job.invoiceRevision}`
          ) : (
            '—'
          )}
        </span>
        <span>
          <span className={`${ui.chip} ${ui[status.tone]}`}>
            <i aria-hidden="true" />
            {status.text}
          </span>
        </span>
        <button type="button" className="btn btn-ghost" onClick={onToggle} aria-expanded={open}>
          {open ? 'Đóng' : 'Chi tiết'}
        </button>
      </div>
      {open ? <JobDetail job={job} onChanged={onChanged} /> : null}
    </div>
  );
}

function JobDetail({ job, onChanged }: { job: PrintJob; onChanged: () => Promise<void> }) {
  const { run, busy, notify } = useCommand();
  const [detail, setDetail] = useState<PrintJobDetail | null>(null);
  const [mode, setMode] = useState<'none' | 'resolve' | 'reprint'>('none');
  const [observed, setObserved] = useState<'printed' | 'not_printed'>('printed');
  const [reason, setReason] = useState('');
  const [paperChecked, setPaperChecked] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    api<PrintJobDetail>('GET', `/staff/print-jobs/${job.id}`)
      .then(setDetail)
      .catch(() => setDetail(null));
  }, [job.id, job.status]);

  const snapshot = (detail?.job.documentSnapshot ?? {}) as {
    items?: {
      name?: string;
      description?: string;
      quantity?: number;
      portion?: string;
      amountVnd?: string;
      note?: string;
    }[];
    notes?: string;
    totalDueVnd?: string;
    remainingVnd?: string;
    invoiceCode?: string;
  };
  const canReprint = ['printed', 'unknown', 'failed'].includes(job.status);

  const submit = async () => {
    if (!reason.trim() || ((mode === 'resolve' || job.status === 'unknown') && !paperChecked))
      return setShowErrors(true);
    const ok =
      mode === 'resolve'
        ? await run('resolve', 'POST', `/staff/print-jobs/${job.id}/resolutions`, {
            observedResult: observed,
            reason: reason.trim(),
            paperChecked: true,
          })
        : await run('reprint', 'POST', `/staff/print-jobs/${job.id}/reprints`, {
            reason: reason.trim(),
            ...(job.status === 'unknown' ? { paperChecked: true } : {}),
          });
    if (!ok) return;
    notify(mode === 'resolve' ? 'Đã lưu kết quả kiểm tra giấy.' : 'Đã tạo việc in lại (có nhãn bản in lại).');
    setMode('none');
    await onChanged();
  };

  return (
    <div className={styles.detail}>
      <div className={styles.snapshot}>
        {snapshot.invoiceCode ? <p className={styles.meta}>Mã bill {snapshot.invoiceCode}</p> : null}
        <ul>
          {(snapshot.items ?? []).map((it, i) => (
            <li key={i}>
              <span>
                {it.name ?? it.description}
                {it.portion ? ` · ${it.portion}` : ''}
                {it.note ? ` · ${it.note}` : ''}
              </span>
              <span className="num">
                {it.quantity ? `× ${it.quantity}` : it.amountVnd ? vnd(it.amountVnd) : ''}
              </span>
            </li>
          ))}
        </ul>
        {snapshot.notes ? <p className={styles.meta}>Ghi chú đơn: {snapshot.notes}</p> : null}
        {snapshot.totalDueVnd ? (
          <p className={styles.meta}>
            Tổng {vnd(snapshot.totalDueVnd)}
            {snapshot.remainingVnd ? ` · Còn cần thu ${vnd(snapshot.remainingVnd)}` : ''}
          </p>
        ) : null}
        <p className={styles.meta}>
          {detail ? `${detail.attempts.length} lần thử in` : 'Đang tải…'}
          {job.finishedAt ? ` · Kết thúc ${clock(job.finishedAt)}` : ''}
        </p>
      </div>

      {mode === 'none' ? (
        <div className={styles.buttons}>
          {job.status === 'unknown' ? (
            <button type="button" className="btn" onClick={() => setMode('resolve')}>
              Đã kiểm tra giấy
            </button>
          ) : null}
          {canReprint ? (
            <button type="button" className="btn btn-ghost" onClick={() => setMode('reprint')}>
              In lại
            </button>
          ) : (
            <span className={styles.hint}>Phiếu chưa in xong nên chưa in lại được.</span>
          )}
        </div>
      ) : (
        <div className={styles.form}>
          {mode === 'resolve' ? (
            <fieldset className={styles.radio}>
              <legend>Kết quả xem giấy</legend>
              <label>
                <input
                  type="radio"
                  checked={observed === 'printed'}
                  onChange={() => setObserved('printed')}
                />
                Đã in ra giấy
              </label>
              <label>
                <input
                  type="radio"
                  checked={observed === 'not_printed'}
                  onChange={() => setObserved('not_printed')}
                />
                Không in ra (được in lại)
              </label>
            </fieldset>
          ) : null}
          <ReasonInput
            id={`print-${job.id}`}
            value={reason}
            onChange={setReason}
            presets={
              mode === 'resolve' ? ['Đã xem khay giấy'] : ['Phiếu bị mất', 'Giấy bị kẹt', 'Bếp cần thêm bản']
            }
            invalid={showErrors && !reason.trim()}
          />
          {mode === 'resolve' || job.status === 'unknown' ? (
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={paperChecked}
                onChange={(e) => setPaperChecked(e.target.checked)}
              />
              Đã kiểm tra giấy ở máy in
            </label>
          ) : null}
          {showErrors && (mode === 'resolve' || job.status === 'unknown') && !paperChecked ? (
            <p className={styles.error}>Phải kiểm tra giấy trước.</p>
          ) : null}
          <div className={styles.buttons}>
            <button type="button" className="btn" onClick={() => void submit()} disabled={!!busy}>
              {mode === 'resolve' ? 'Lưu kết quả' : 'Tạo việc in lại'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setMode('none')}>
              Thôi
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
