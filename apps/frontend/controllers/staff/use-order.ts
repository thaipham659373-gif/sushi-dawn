'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { errorText } from '@/models/api';
import * as OrderModel from '@/models/order.model';
import type { StaffOrderDetail } from '@/models/types/staff';
import { useCallback, useEffect, useState } from 'react';

/** Controller của OrderScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useOrder({ orderId }: { orderId: string }) {
  const { tables, version } = useStaff();
  const [detail, setDetail] = useState<StaffOrderDetail | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      setDetail(await OrderModel.orderDetail(orderId));
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [orderId]);
  useEffect(() => {
    void load();
  }, [load, version]);
  useEffect(() => {
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);
  return { tables, detail, error, load };
}
