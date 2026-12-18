'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { usePeriod } from '@/controllers/manager/use-period';
import { errorText } from '@/models/api';
import { periodQuery, validPeriod } from '@/models/manager/period';
import * as ReportModel from '@/models/report.model';
import * as TableModel from '@/models/table.model';
import type { DiningTable, DishWaitRow, TableTimeRow } from '@/models/types/manager';
import { useEffect, useMemo, useState } from 'react';

export type Tab = 'table' | 'dish';

export type DishAgg = {
  name: string;
  orders: number;
  served: number;
  excluded: number;
  avg: number | null;
  max: number | null;
  missing: number;
};

/** Controller của TimesScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useTimes() {
  const { handleAuthError } = useManager();
  const [period, setPeriod] = usePeriod('7');
  const [tab, setTab] = useState<Tab>('table');
  const [visits, setVisits] = useState<{ items: TableTimeRow[]; complete: boolean } | null>(null);
  const [dishes, setDishes] = useState<{ items: DishWaitRow[]; complete: boolean } | null>(null);
  const [tables, setTables] = useState<Map<string, DiningTable>>(new Map());
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    TableModel.allTables()
      .then(({ items }) => !cancelled && setTables(new Map(items.map((t) => [t.id, t]))))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!validPeriod(period)) return;
    let cancelled = false;
    setVisits(null);
    setDishes(null);
    const q = periodQuery(period);
    ReportModel.tableTimes(q)
      .then((v) => {
        if (!cancelled) {
          setVisits(v);
          setError('');
        }
      })
      .catch((e) => !cancelled && !handleAuthError(e) && setError(errorText(e)));
    ReportModel.dishWaitTimes(q)
      .then((d) => !cancelled && setDishes(d))
      .catch((e) => !cancelled && !handleAuthError(e) && setError(errorText(e)));
    return () => {
      cancelled = true;
    };
  }, [period, handleAuthError]);
  const tableStats = useMemo(() => {
    const closed = (visits?.items ?? []).filter((v) => v.tableSeconds != null);
    const total = closed.reduce((s, v) => s + (v.tableSeconds ?? 0), 0);
    return {
      closed: closed.length,
      open: (visits?.items.length ?? 0) - closed.length,
      avg: closed.length ? total / closed.length : null,
      max: closed.length ? Math.max(...closed.map((v) => v.tableSeconds ?? 0)) : null,
    };
  }, [visits]);
  const dishStats = useMemo(() => {
    const map = new Map<string, DishAgg & { weighted: number; weight: number }>();
    for (const r of dishes?.items ?? []) {
      const a =
        map.get(r.dishNameSnapshot) ??
        ({
          name: r.dishNameSnapshot,
          orders: 0,
          served: 0,
          excluded: 0,
          avg: null,
          max: null,
          missing: 0,
          weighted: 0,
          weight: 0,
        } as DishAgg & { weighted: number; weight: number });
      a.orders += 1;
      a.served += r.servedQuantity;
      a.excluded += r.excludedQuantity;
      if (r.waitSeconds == null) a.missing += 1;
      else {
        // Bình quân theo số phần đã giao: dòng gọi 5 phần nặng hơn dòng gọi 1 phần.
        const w = Math.max(1, r.servedQuantity);
        a.weighted += r.waitSeconds * w;
        a.weight += w;
        a.max = Math.max(a.max ?? 0, r.waitSeconds);
      }
      map.set(r.dishNameSnapshot, a);
    }
    const list: DishAgg[] = [...map.values()].map((a) => ({
      ...a,
      avg: a.weight ? a.weighted / a.weight : null,
    }));
    list.sort((x, y) => (y.avg ?? -1) - (x.avg ?? -1));
    const measured = (dishes?.items ?? []).filter((r) => r.waitSeconds != null);
    const w = measured.reduce((s, r) => s + Math.max(1, r.servedQuantity), 0);
    const overall = w
      ? measured.reduce((s, r) => s + (r.waitSeconds ?? 0) * Math.max(1, r.servedQuantity), 0) / w
      : null;
    return {
      list,
      overall,
      measured: measured.length,
      missing: (dishes?.items.length ?? 0) - measured.length,
    };
  }, [dishes]);
  const tableName = (id: string) => {
    const t = tables.get(id);
    return t ? `${t.code}${t.name && t.name !== t.code ? ' · ' + t.name : ''}` : 'Bàn';
  };
  const partial = (tab === 'table' ? visits : dishes)?.complete === false;
  return {
    period,
    setPeriod,
    tab,
    setTab,
    visits,
    dishes,
    error,
    tableStats,
    dishStats,
    tableName,
    partial,
  };
}
