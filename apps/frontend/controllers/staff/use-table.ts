'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { errorText } from '@/models/api';
import * as BillModel from '@/models/bill.model';
import type { StaffInvoice, VisitDetail } from '@/models/types/staff';
import * as VisitModel from '@/models/visit.model';
import { useCallback, useEffect, useState } from 'react';

/** Controller của TableScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useTable({ code }: { code: string }) {
  const { tables, tablesLoaded, now, version } = useStaff();
  const table = tables.find((t) => t.code === code);
  const visitId = table?.visitId ?? null;
  const [detail, setDetail] = useState<VisitDetail | null>(null);
  const [invoice, setInvoice] = useState<StaffInvoice | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!visitId) return;
    try {
      const [d, inv] = await Promise.all([
        VisitModel.visitDetail(visitId),
        BillModel.staffInvoice(visitId).catch(() => null),
      ]);
      setDetail(d);
      setInvoice(inv);
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [visitId]);
  useEffect(() => {
    setDetail(null);
    setInvoice(null);
  }, [visitId]);
  useEffect(() => {
    void load();
  }, [load, version]);
  return { tablesLoaded, now, table, visitId, detail, invoice, error };
}
