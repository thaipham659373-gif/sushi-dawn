'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { usePeriod } from '@/controllers/manager/use-period';
import { errorText } from '@/models/api';
import { fitGroup, periodKeys, periodQuery, pointLabel, validPeriod } from '@/models/manager/period';
import * as ReportModel from '@/models/report.model';
import type { GuestRow } from '@/models/types/manager';
import { useEffect, useMemo, useState } from 'react';

/** Controller của GuestsScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useGuests() {
  const { handleAuthError } = useManager();
  const [period, setPeriod] = usePeriod('7');
  const [rows, setRows] = useState<GuestRow[] | null>(null);
  const [error, setError] = useState('');
  const groupBy = fitGroup(period);
  useEffect(() => {
    if (!validPeriod(period)) return;
    let cancelled = false;
    setRows(null);
    ReportModel.guests(periodQuery(period, { groupBy, limit: '100' }))
      .then((r) => {
        if (!cancelled) {
          setRows(r.items);
          setError('');
        }
      })
      .catch((e) => !cancelled && !handleAuthError(e) && setError(errorText(e)));
    return () => {
      cancelled = true;
    };
  }, [period, groupBy, handleAuthError]);
  const sum = useMemo(
    () =>
      (rows ?? []).reduce(
        (s, r) => ({
          visits: s.visits + r.visits,
          participants: s.participants + r.participants,
          adults: s.adults + r.adults,
          children: s.children + r.children,
        }),
        { visits: 0, participants: 0, adults: 0, children: 0 },
      ),
    [rows],
  );
  const points = useMemo(() => {
    const map = new Map((rows ?? []).map((r) => [r.day, r]));
    return periodKeys({ ...period, groupBy }).map((k) => {
      const r = map.get(k);
      return {
        key: k,
        label: pointLabel(k),
        value: r?.participants ?? 0,
        detail: r ? `${r.adults} người lớn · ${r.children} trẻ em · ${r.visits} lượt` : undefined,
      };
    });
  }, [rows, period, groupBy]);
  const groupText = groupBy === 'day' ? 'ngày' : groupBy === 'month' ? 'tháng' : 'năm';
  return { period, setPeriod, rows, error, groupBy, sum, points, groupText };
}
