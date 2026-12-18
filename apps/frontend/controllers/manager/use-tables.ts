'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { errorText } from '@/models/api';
import * as TableModel from '@/models/table.model';
import type { DiningTable, TableQr } from '@/models/types/manager';
import { qrImage } from '@/views/manager/tables/qr';
import { useCallback, useEffect, useState } from 'react';

export type Selected = {
  table: DiningTable;
  qr: TableQr | null;
  image: string | null;
  error: string;
};

export type PrintItem = { code: string; name: string; image: string };

/** Controller của TablesScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useTables() {
  const { handleAuthError } = useManager();
  const [tables, setTables] = useState<DiningTable[] | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Selected | null>(null);
  const [printing, setPrinting] = useState<PrintItem[] | null>(null);
  const [preparing, setPreparing] = useState(false);
  const load = useCallback(async () => {
    try {
      const { items } = await TableModel.allTables();
      setTables(items);
      setError('');
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    }
  }, [handleAuthError]);
  useEffect(() => {
    void load();
  }, [load]);
  const fetchQr = async (table: DiningTable) => {
    const qr = await TableModel.tableQr(table.id);
    return { qr, image: await qrImage(qr.url) };
  };
  const select = async (table: DiningTable) => {
    setSelected({ table, qr: null, image: null, error: '' });
    try {
      const { qr, image } = await fetchQr(table);
      setSelected((s) => (s?.table.id === table.id ? { table, qr, image, error: '' } : s));
    } catch (e) {
      if (handleAuthError(e)) return;
      setSelected((s) =>
        s?.table.id === table.id ? { table, qr: null, image: null, error: errorText(e) } : s,
      );
    }
  };
  const printAll = async () => {
    if (!tables || preparing) return;
    setPreparing(true);
    try {
      const items: PrintItem[] = [];
      for (const t of tables.filter((x) => x.active)) {
        const { image } = await fetchQr(t);
        items.push({ code: t.code, name: t.name, image });
      }
      setPrinting(items);
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    } finally {
      setPreparing(false);
    }
  };
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(null);
    window.addEventListener('afterprint', done);
    const timer = window.setTimeout(() => window.print(), 300);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', done);
    };
  }, [printing]);
  const active = tables?.filter((t) => t.active) ?? [];
  const busy = tables?.filter((t) => t.active && t.hasOpenVisit).length ?? 0;
  return {
    tables,
    error,
    selected,
    setSelected,
    printing,
    setPrinting,
    preparing,
    select,
    printAll,
    active,
    busy,
  };
}
