'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { usePeriod } from '@/controllers/manager/use-period';
import { errorText } from '@/models/api';
import * as BankAccountModel from '@/models/bank-account.model';
import { businessDate } from '@/models/manager/bill-data';
import { type Period, periodQuery, pointLabel, validPeriod } from '@/models/manager/period';
import * as ReportModel from '@/models/report.model';
import type { BankConfig, ReportOverview, RevenueRow } from '@/models/types/manager';
import { vnd } from '@/views/shared/format';
import { useEffect, useMemo, useState } from 'react';

export type Cached = { at: string; period: Period; overview: ReportOverview };

export const CACHE = 'sd-manager-overview';

/** Controller của OverviewScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useOverview() {
  const { account, handleAuthError } = useManager();
  const [period, setPeriod] = usePeriod('today');
  const [overview, setOverview] = useState<ReportOverview | null>(null);
  const [series, setSeries] = useState<RevenueRow[] | null>(null);
  const [bank, setBank] = useState<BankConfig | null>(null);
  const [error, setError] = useState('');
  const [stale, setStale] = useState<string | null>(null);
  useEffect(() => {
    if (!validPeriod(period)) return;
    let cancelled = false;
    setOverview(null);
    ReportModel.overview(periodQuery(period))
      .then((o) => {
        if (cancelled) return;
        setOverview(o);
        setStale(null);
        setError('');
        try {
          localStorage.setItem(CACHE, JSON.stringify({ at: new Date().toISOString(), period, overview: o }));
        } catch {
          /* bỏ qua */
        }
      })
      .catch((e) => {
        if (cancelled || handleAuthError(e)) return;
        // Mất mạng: hiện số liệu đã tải lần trước (nếu cùng kỳ) và ghi rõ thời điểm.
        try {
          const cached = JSON.parse(localStorage.getItem(CACHE) ?? 'null') as Cached | null;
          if (cached && cached.period.from === period.from && cached.period.to === period.to) {
            setOverview(cached.overview);
            setStale(cached.at);
            return;
          }
        } catch {
          /* bỏ qua */
        }
        setError(errorText(e));
      });
    return () => {
      cancelled = true;
    };
  }, [period, handleAuthError]);
  useEffect(() => {
    let cancelled = false;
    const last7 = {
      preset: 'custom' as const,
      from: businessDate(-6),
      to: businessDate(),
      groupBy: 'day' as const,
    };
    ReportModel.revenue(periodQuery(last7, { groupBy: 'day' }))
      .then((r) => !cancelled && setSeries(r.items))
      .catch(() => !cancelled && setSeries([]));
    BankAccountModel.bankAccount()
      .then((b) => !cancelled && setBank(b))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  const points = useMemo(() => {
    const map = new Map((series ?? []).map((r) => [r.period, r]));
    return Array.from({ length: 7 }, (_, i) => businessDate(i - 6)).map((day) => ({
      key: day,
      label: pointLabel(day),
      value: Number(map.get(day)?.revenueVnd ?? 0),
      detail: map.get(day) ? `Tiền vào ${vnd(map.get(day)!.cashInVnd)}` : undefined,
    }));
  }, [series]);
  const net = overview ? Number(overview.cashInVnd) - Number(overview.cashOutVnd) : 0;
  const hasBank = !!bank?.bankAccount;
  return { account, period, setPeriod, overview, series, bank, error, stale, points, net, hasBank };
}
