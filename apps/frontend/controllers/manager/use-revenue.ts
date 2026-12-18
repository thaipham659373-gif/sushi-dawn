'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { usePeriod } from '@/controllers/manager/use-period';
import { errorText } from '@/models/api';
import { fitGroup, periodKeys, periodQuery, pointLabel, validPeriod } from '@/models/manager/period';
import * as ReportModel from '@/models/report.model';
import type { RevenueRow } from '@/models/types/manager';
import { useEffect, useMemo, useState } from 'react';

/** Controller của RevenueScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useRevenue() {
  const { handleAuthError } = useManager();
  const [period, setPeriod] = usePeriod('7');
  const [rows, setRows] = useState<RevenueRow[] | null>(null);
  const [reductions, setReductions] = useState<{ total: number; complete: boolean } | null>(null);
  const [error, setError] = useState('');
  const groupBy = fitGroup(period);
  useEffect(() => {
    if (!validPeriod(period)) return;
    let cancelled = false;
    setRows(null);
    setReductions(null);
    ReportModel.revenue(periodQuery(period, { groupBy, limit: '100' }))
      .then((r) => {
        if (!cancelled) {
          setRows(r.items);
          setError('');
        }
      })
      .catch((e) => !cancelled && !handleAuthError(e) && setError(errorText(e)));
    ReportModel.cashFlow(periodQuery(period))
      .then(({ items, complete }) => {
        if (cancelled) return;
        const total = items
          .filter((m) => m.kind === 'sale_reduction')
          .reduce((s, m) => s + Number(m.outgoingVnd), 0);
        setReductions({ total, complete });
      })
      .catch(() => !cancelled && setReductions(null));
    return () => {
      cancelled = true;
    };
  }, [period, groupBy, handleAuthError]);
  const net = (rows ?? []).reduce((s, r) => s + Number(r.revenueVnd), 0);
  const cashIn = (rows ?? []).reduce((s, r) => s + Number(r.cashInVnd), 0);
  const cashOut = (rows ?? []).reduce((s, r) => s + Number(r.cashOutVnd), 0);
  const points = useMemo(() => {
    const map = new Map((rows ?? []).map((r) => [r.period, r]));
    return periodKeys({ ...period, groupBy }).map((k) => ({
      key: k,
      label: pointLabel(k),
      value: Number(map.get(k)?.revenueVnd ?? 0),
    }));
  }, [rows, period, groupBy]);
  const groupText = groupBy === 'day' ? 'ngày' : groupBy === 'month' ? 'tháng' : 'năm';
  return {
    period,
    setPeriod,
    rows,
    reductions,
    error,
    groupBy,
    net,
    cashIn,
    cashOut,
    points,
    groupText,
  };
}
