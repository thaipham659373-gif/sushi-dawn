'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { useCommand } from '@/controllers/staff/use-command';
import { errorText } from '@/models/api';
import * as PrintModel from '@/models/print.model';
import type { PrintJob, PrintJobDetail, PrintJobStatus } from '@/models/types/staff';
import { useCallback, useEffect, useState } from 'react';

export const WAITING: PrintJobStatus[] = ['pending', 'queued', 'claimed', 'sending'];

export type Filter = 'all' | 'waiting' | 'unknown' | 'failed' | 'printed';

export const matches = (job: PrintJob, f: Filter) =>
  f === 'all' ||
  (f === 'waiting'
    ? WAITING.includes(job.status)
    : f === 'unknown'
      ? job.status === 'unknown'
      : f === 'failed'
        ? job.status === 'failed'
        : job.status === 'printed');

/** Controller của PrintQueueScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function usePrintQueue() {
  const { version } = useStaff();
  const [jobs, setJobs] = useState<PrintJob[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const page = await PrintModel.printJobs();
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
    const page = await PrintModel.printJobsAfter(cursor);
    setJobs((list) => [...(list ?? []), ...page.items]);
    setCursor(page.nextCursor);
  };
  const all = jobs ?? [];
  const count = (f: Filter) => all.filter((j) => matches(j, f)).length;
  const shown = all.filter((j) => matches(j, filter));
  return { jobs, cursor, filter, setFilter, openId, setOpenId, error, load, more, count, shown };
}

/** Controller của JobDetail: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useJobDetail({ job, onChanged }: { job: PrintJob; onChanged: () => Promise<void> }) {
  const { run, busy, notify } = useCommand();
  const [detail, setDetail] = useState<PrintJobDetail | null>(null);
  const [mode, setMode] = useState<'none' | 'resolve' | 'reprint'>('none');
  const [observed, setObserved] = useState<'printed' | 'not_printed'>('printed');
  const [reason, setReason] = useState('');
  const [paperChecked, setPaperChecked] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  useEffect(() => {
    PrintModel.printJobDetail(job.id)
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
        ? await run(
            'resolve',
            PrintModel.resolvePrintJob(job.id, {
              observedResult: observed,
              reason: reason.trim(),
              paperChecked: true,
            }),
          )
        : await run(
            'reprint',
            PrintModel.reprint(job.id, {
              reason: reason.trim(),
              ...(job.status === 'unknown' ? { paperChecked: true } : {}),
            }),
          );
    if (!ok) return;
    notify(mode === 'resolve' ? 'Đã lưu kết quả kiểm tra giấy.' : 'Đã tạo việc in lại (có nhãn bản in lại).');
    setMode('none');
    await onChanged();
  };
  return {
    busy,
    detail,
    mode,
    setMode,
    observed,
    setObserved,
    reason,
    setReason,
    paperChecked,
    setPaperChecked,
    showErrors,
    snapshot,
    canReprint,
    submit,
  };
}
