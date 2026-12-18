'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { errorText } from '@/models/api';
import * as OrderModel from '@/models/order.model';
import type { StaffOrder, StaffOrderStatus } from '@/models/types/staff';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

export type Tab = 'pending' | 'approved' | 'completed' | 'closed';

/** Controller của OrdersScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useOrders({ initialTable }: { initialTable: string | null }) {
  const router = useRouter();
  const { tables, version } = useStaff();
  const [tab, setTab] = useState<Tab>('pending');
  const [tableCode, setTableCode] = useState<string>(initialTable ?? '');
  const [orders, setOrders] = useState<StaffOrder[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState('');
  const openTables = tables.filter((t) => t.visitId);
  const visitId = tableCode ? (tables.find((t) => t.code === tableCode)?.visitId ?? null) : null;
  const pendingCount = tables.reduce((n, t) => n + t.pendingOrders, 0);
  const query = useCallback(
    (status: StaffOrderStatus, more?: string) => {
      const sort = status === 'pending' || status === 'approved' ? 'receivedAt asc' : 'receivedAt desc';
      const params = new URLSearchParams({ status, sort, limit: '50' });
      if (visitId) params.set('visitId', visitId);
      if (more) params.set('cursor', more);
      return OrderModel.staffOrders(params.toString());
    },
    [visitId],
  );
  const load = useCallback(async () => {
    if (tableCode && !visitId) {
      setOrders([]);
      return;
    }
    try {
      if (tab === 'closed') {
        const [rejected, cancelled] = await Promise.all([query('rejected'), query('cancelled')]);
        setOrders(
          [...rejected.items, ...cancelled.items].sort(
            (a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt),
          ),
        );
        setCursor(null);
      } else {
        const page = await query(tab);
        setOrders(page.items);
        setCursor(page.nextCursor);
      }
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [tab, tableCode, visitId, query]);
  useEffect(() => {
    setOrders(null);
  }, [tab, tableCode]);
  useEffect(() => {
    void load();
  }, [load, version]);
  useEffect(() => {
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);
  const more = async () => {
    if (!cursor || tab === 'closed') return;
    try {
      const page = await query(tab, cursor);
      setOrders((list) => [...(list ?? []), ...page.items]);
      setCursor(page.nextCursor);
    } catch (e) {
      setError(errorText(e));
    }
  };
  const pickTable = (code: string) => {
    setTableCode(code);
    router.replace(code ? `/nhan-vien/don?ban=${encodeURIComponent(code)}` : '/nhan-vien/don', {
      scroll: false,
    });
  };
  return {
    tables,
    tab,
    setTab,
    tableCode,
    orders,
    cursor,
    error,
    openTables,
    visitId,
    pendingCount,
    more,
    pickTable,
  };
}
