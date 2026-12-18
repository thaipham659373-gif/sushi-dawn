'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import * as OrderModel from '@/models/order.model';
import type { StaffOrder } from '@/models/types/staff';
import { useCallback, useEffect, useState } from 'react';

/** Controller của TableOrders: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useTableOrders({ visitId, code }: { visitId: string; code: string }) {
  const { version } = useStaff();
  const [orders, setOrders] = useState<StaffOrder[] | null>(null);
  const load = useCallback(async () => {
    try {
      const page = await OrderModel.ordersOfVisit(visitId);
      setOrders(page.items);
    } catch {
      /* giữ danh sách cũ */
    }
  }, [visitId]);
  useEffect(() => {
    void load();
  }, [load, version]);
  return { orders };
}
