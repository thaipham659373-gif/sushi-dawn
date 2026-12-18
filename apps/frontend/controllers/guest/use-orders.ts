'use client';

import { useGuest } from '@/controllers/guest/GuestProvider';
import { errorText, isApiError } from '@/models/api';
import * as OrderModel from '@/models/order.model';
import type { Order } from '@/models/types/guest';
import { useCallback, useEffect, useMemo, useState } from 'react';

export type Filter = 'all' | 'mine';

/** Controller của OrdersScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useOrders() {
  const { session, csrf, refresh, notify, tableCode } = useGuest();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const load = useCallback(async () => {
    try {
      const { items } = await OrderModel.tableOrders({ limit: 50 });
      setOrders(items);
      setLoadError('');
    } catch (error) {
      if (isApiError(error, 401)) return void refresh();
      setLoadError(errorText(error));
    }
  }, [refresh]);
  useEffect(() => {
    void load();
  }, [load, session]);
  useEffect(() => {
    const timer = window.setInterval(load, 10_000);
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);
  const myId = session.device.id;
  const visible = useMemo(
    () => (orders ?? []).filter((order) => filter === 'all' || order.creatorSessionId === myId),
    [orders, filter, myId],
  );
  const mineCount = (orders ?? []).filter((order) => order.creatorSessionId === myId).length;
  async function cancel(order: Order, key: string) {
    try {
      await OrderModel.cancelMyOrder(order.id, {
        csrf,
        idempotencyKey: key,
        body: { reason: null },
      });
      notify('Đã hủy đơn.');
    } catch (error) {
      notify(errorText(error), { tone: 'error' });
      if (isApiError(error) && error.code.startsWith('CSRF')) void refresh();
    } finally {
      await load();
    }
  }
  return {
    session,
    tableCode,
    orders,
    loadError,
    filter,
    setFilter,
    load,
    myId,
    visible,
    mineCount,
    cancel,
  };
}
