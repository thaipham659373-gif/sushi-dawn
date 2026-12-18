'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { errorText } from '@/models/api';
import * as BillModel from '@/models/bill.model';
import { businessDate } from '@/models/manager/bill-data';
import type { InvoiceSummary } from '@/models/types/manager';
import { useCallback, useEffect, useMemo, useState } from 'react';

export type Period = 'today' | '7' | '30' | 'custom';

export function range(period: Period, from: string, to: string) {
  if (period === 'today') return { from: businessDate(), to: businessDate() };
  if (period === '7') return { from: businessDate(-6), to: businessDate() };
  if (period === '30') return { from: businessDate(-29), to: businessDate() };
  return { from, to };
}

/** Controller của InvoicesScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useInvoices() {
  const { handleAuthError } = useManager();
  const [period, setPeriod] = useState<Period>('7');
  const [customFrom, setCustomFrom] = useState(businessDate(-6));
  const [customTo, setCustomTo] = useState(businessDate());
  const [status, setStatus] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<InvoiceSummary[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);
  const { from, to } = range(period, customFrom, customTo);
  const badRange = !from || !to || from > to;
  const query = useCallback(
    // Đổi lựa chọn trên màn thành bộ lọc của BillModel.invoices.
    // Tìm theo mã thì bỏ giới hạn kỳ để thấy cả bill cũ.
    (cursor?: string | null): BillModel.InvoiceFilter =>
      search
        ? { invoiceCode: search, status, cursor }
        : { fromBusinessDate: from, toBusinessDate: to, status, cursor },
    [from, to, status, search],
  );
  const load = useCallback(async () => {
    if (badRange && !search) return;
    setItems(null);
    try {
      const page = await BillModel.invoices(query());
      setItems(page.items);
      setNextCursor(page.nextCursor);
      setError('');
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    }
  }, [query, badRange, search, handleAuthError]);
  useEffect(() => {
    void load();
  }, [load]);
  const loadMore = async () => {
    if (!nextCursor) return;
    try {
      const page = await BillModel.invoices(query(nextCursor));
      setItems((list) => [...(list ?? []), ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    }
  };
  const summary = useMemo(() => {
    const list = items ?? [];
    const paid = list.filter((i) => i.status === 'paid');
    return {
      count: list.length,
      paid: paid.length,
      open: list.length - paid.length,
      total: paid.reduce((s, i) => s + Number(i.totalDueVnd), 0),
    };
  }, [items]);
  return {
    period,
    setPeriod,
    customFrom,
    setCustomFrom,
    customTo,
    setCustomTo,
    status,
    setStatus,
    searchInput,
    setSearchInput,
    search,
    items,
    nextCursor,
    error,
    from,
    to,
    badRange,
    loadMore,
    summary,
  };
}
