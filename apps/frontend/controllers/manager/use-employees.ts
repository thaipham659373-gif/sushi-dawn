'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { type Created } from '@/controllers/manager/use-create-panel';
import { errorText } from '@/models/api';
import * as EmployeeModel from '@/models/employee.model';
import type { Employee } from '@/models/types/manager';
import { useCallback, useEffect, useRef, useState } from 'react';

export type Filter = 'all' | 'active' | 'locked';

/** Đổi lựa chọn trên màn (Tất cả / Đang dùng / Bị khóa + ô tìm) thành bộ lọc của EmployeeModel. */
export function query(filter: Filter, search: string, cursor?: string | null): EmployeeModel.EmployeeFilter {
  return { active: filter === 'all' ? undefined : filter === 'active', search, cursor };
}

/** Controller của EmployeesScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useEmployees() {
  const { handleAuthError } = useManager();
  const [filter, setFilter] = useState<Filter>('all');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<Employee[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<{ mode: 'create' } | { mode: 'manage'; employee: Employee } | null>(
    null,
  );
  const [created, setCreated] = useState<Created | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);
  const load = useCallback(async () => {
    try {
      const page = await EmployeeModel.employees(query(filter, search));
      setItems(page.items);
      setNextCursor(page.nextCursor);
      setError('');
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    }
  }, [filter, search, handleAuthError]);
  useEffect(() => {
    void load();
  }, [load]);
  const loadMore = async () => {
    if (!nextCursor) return;
    try {
      const page = await EmployeeModel.employees(query(filter, search, nextCursor));
      setItems((list) => [...(list ?? []), ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    }
  };
  /** Tải lại danh sách và bản mới nhất (etag mới) của tài khoản đang mở. */
  const refreshManaged = useCallback(async () => {
    void load();
    if (panel?.mode !== 'manage') return;
    try {
      const page = await EmployeeModel.employees({ search: panel.employee.username });
      const fresh = page.items.find((e) => e.id === panel.employee.id);
      if (fresh) setPanel({ mode: 'manage', employee: fresh });
    } catch (e) {
      handleAuthError(e);
    }
  }, [load, panel, handleAuthError]);
  const open = (next: typeof panel) => {
    setPanel(next);
    // Màn hẹp: bảng điều khiển nằm trên danh sách → cuộn tới.
    window.setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const counts = items ? `${items.length}${nextCursor ? '+' : ''} tài khoản` : '';
  return {
    filter,
    setFilter,
    searchInput,
    setSearchInput,
    search,
    items,
    nextCursor,
    error,
    panel,
    setPanel,
    created,
    setCreated,
    panelRef,
    load,
    loadMore,
    refreshManaged,
    open,
    counts,
  };
}
