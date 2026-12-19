'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { errorText } from '@/models/api';
import * as BillModel from '@/models/bill.model';
import * as EmployeeModel from '@/models/employee.model';
import * as TableModel from '@/models/table.model';
import type { DiningTable, Employee, InvoiceDetail, VisitHistory } from '@/models/types/manager';
import * as VisitModel from '@/models/visit.model';
import { useEffect, useMemo, useState } from 'react';

/** Controller của InvoiceDetailScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useInvoiceDetail({ invoiceId }: { invoiceId: string }) {
  const { handleAuthError } = useManager();
  const [data, setData] = useState<InvoiceDetail | null>(null);
  const [visit, setVisit] = useState<VisitHistory | null>(null);
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [staff, setStaff] = useState<Employee[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const detail = await BillModel.invoiceDetail(invoiceId);
        if (cancelled) return;
        setData(detail);
        const [v, t, s] = await Promise.all([
          VisitModel.visitHistory(detail.bill.visitId).catch(() => null),
          TableModel.managerTables().catch(() => null),
          EmployeeModel.employees().catch(() => null),
        ]);
        if (cancelled) return;
        setVisit(v);
        setTables(t?.items ?? []);
        setStaff(s?.items ?? []);
      } catch (e) {
        if (!cancelled && !handleAuthError(e)) setError(errorText(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [invoiceId, handleAuthError]);
  const who = useMemo(() => {
    const map = new Map(staff.map((s) => [s.id, s.displayName]));
    return (id: string | null | undefined) => (id && map.get(id)) || 'Nhân viên';
  }, [staff]);
  // Link ảnh chứng từ (QL10) do Model ghép; View chỉ nhận hàm này để hiển thị.
  return { data, visit, tables, error, who, attachmentUrl: BillModel.attachmentUrl };
}
