'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { useCommand } from '@/controllers/staff/use-command';
import * as RequestModel from '@/models/request.model';
import type { PaymentRequest, StaffTable } from '@/models/types/staff';
import { useCallback, useEffect, useState } from 'react';

/** Controller của PaymentsScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function usePayments() {
  const { tables, version } = useStaff();
  const { run, busy, notify } = useCommand();
  const [requests, setRequests] = useState<PaymentRequest[] | null>(null);
  const load = useCallback(async () => {
    try {
      const page = await RequestModel.openPaymentRequests();
      setRequests(page.items);
    } catch {
      /* giữ danh sách cũ */
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load, version]);
  const tableOf = (visitId: string) => tables.find((t) => t.visitId === visitId);
  const openRequests = (requests ?? []).filter((r) => tableOf(r.visitId));
  const checkout = tables.filter((t) => t.state === 'checkout');
  const paid = tables.filter((t) => t.state === 'paid');
  const handle = async (r: PaymentRequest, code: string) => {
    const ok = await run('handle:' + r.id, RequestModel.handlePaymentRequest(r.id, {}));
    if (!ok) return;
    notify(`Đã tiếp nhận yêu cầu thanh toán của ${code}.`);
    await load();
  };
  const billHref = (t: StaffTable) => `/nhan-vien/ban/${encodeURIComponent(t.code)}/bill`;
  return { busy, tableOf, openRequests, checkout, paid, handle, billHref };
}
