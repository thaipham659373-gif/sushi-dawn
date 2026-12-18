'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { usePeriod } from '@/controllers/manager/use-period';
import { errorText } from '@/models/api';
import { periodQuery, validPeriod } from '@/models/manager/period';
import * as ReportModel from '@/models/report.model';
import type { CashMovement } from '@/models/types/manager';
import { useEffect, useMemo, useState } from 'react';

export const PAGE = 50;

/** Controller của CashFlowScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useCashFlow() {
  const { handleAuthError } = useManager();
  const [period, setPeriod] = usePeriod('7');
  const [totals, setTotals] = useState<{ in: number; out: number } | null>(null);
  const [moves, setMoves] = useState<{ items: CashMovement[]; complete: boolean } | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!validPeriod(period)) return;
    let cancelled = false;
    setTotals(null);
    setMoves(null);
    setShown(PAGE);
    ReportModel.revenue(periodQuery(period, { groupBy: 'year' }))
      .then((r) => {
        if (cancelled) return;
        setTotals({
          in: r.items.reduce((s, x) => s + Number(x.cashInVnd), 0),
          out: r.items.reduce((s, x) => s + Number(x.cashOutVnd), 0),
        });
        setError('');
      })
      .catch((e) => !cancelled && !handleAuthError(e) && setError(errorText(e)));
    ReportModel.cashFlow(periodQuery(period))
      .then((m) => !cancelled && setMoves(m))
      .catch((e) => !cancelled && !handleAuthError(e) && setError(errorText(e)));
    return () => {
      cancelled = true;
    };
  }, [period, handleAuthError]);
  const byMethod = useMemo(() => {
    const sum = { cash: { in: 0, out: 0 }, bank_transfer: { in: 0, out: 0 } } as Record<
      string,
      { in: number; out: number }
    >;
    for (const m of moves?.items ?? []) {
      const s = sum[m.method] ?? (sum[m.method] = { in: 0, out: 0 });
      s.in += Number(m.incomingVnd);
      s.out += Number(m.outgoingVnd);
    }
    return sum;
  }, [moves]);
  const change = (moves?.items ?? []).reduce((s, m) => s + Number(m.cashChangeVnd), 0);
  const list = [...(moves?.items ?? [])].reverse();
  return { period, setPeriod, totals, moves, shown, setShown, error, byMethod, change, list };
}
