'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { useCommand } from '@/controllers/staff/use-command';
import { errorText } from '@/models/api';
import * as OrderModel from '@/models/order.model';
import type { StaffOrder, StaffOrderItem } from '@/models/types/staff';
import { remainingOf } from '@/models/types/staff';
import { useCallback, useEffect, useState } from 'react';

/** Controller của DeliveryScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useDelivery() {
  const { tables, version } = useStaff();
  const { run, busy, notify } = useCommand();
  const [orders, setOrders] = useState<StaffOrder[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const page = await OrderModel.ordersToDeliver();
      setOrders(page.items);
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
  const deliver = async (item: StaffOrderItem, quantity: number, code: string | null) => {
    const ok = await run(
      'deliver:' + item.id,
      OrderModel.deliverItem(item.id, {
        quantity,
      }),
    );
    if (!ok) return;
    notify(`${code ? code + ' · ' : ''}Đã ghi giao ${quantity} phần ${item.dishNameSnapshot}.`);
    await load();
  };
  const open = (orders ?? []).filter((o) => o.items.some((i) => remainingOf(i) > 0));
  const total = open.reduce((n, o) => n + o.items.reduce((m, i) => m + remainingOf(i), 0), 0);
  return { tables, busy, orders, error, deliver, open, total };
}
