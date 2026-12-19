'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { useCommand } from '@/controllers/staff/use-command';
import { errorText } from '@/models/api';
import * as MenuModel from '@/models/menu.model';
import type { AvailabilityDish } from '@/models/types/staff';
import { useCallback, useEffect, useMemo, useState } from 'react';

export type Filter = 'all' | 'on' | 'off';

/** Bỏ dấu tiếng Việt để tìm "ca hoi" ra "Cá hồi". */
export const plain = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Controller của AvailabilityScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useAvailability() {
  const { version } = useStaff();
  const { run, busy, notify } = useCommand();
  const [dishes, setDishes] = useState<AvailabilityDish[] | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [confirm, setConfirm] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      // Thực đơn có thể hơn 100 món: đọc hết các trang (tối đa 1.000 món).
      const { items } = await MenuModel.availabilityList({ maxPages: 10 });
      setDishes(items);
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load, version]);
  useEffect(() => {
    const timer = window.setInterval(() => void load(), 20_000);
    return () => window.clearInterval(timer);
  }, [load]);
  const groups = useMemo(() => [...new Set((dishes ?? []).map((d) => d.groupName ?? 'Khác'))], [dishes]);
  const soldOut = (dishes ?? []).filter((d) => d.active && !d.available).length;
  const shown = (dishes ?? []).filter(
    (d) =>
      (!group || (d.groupName ?? 'Khác') === group) &&
      (filter === 'all' || (filter === 'on' ? d.active && d.available : !d.available || !d.active)) &&
      (!query.trim() || plain(d.name).includes(plain(query.trim()))),
  );
  const toggle = async (dish: AvailabilityDish) => {
    const available = !dish.available;
    const ok = await run(
      'toggle:' + dish.id,
      MenuModel.setAvailability(dish.id, {
        available,
        reason: available ? 'Bếp xác nhận phục vụ lại được' : 'Bếp báo hết món',
      }),
    );
    setConfirm(null);
    if (!ok) return;
    setDishes((list) => (list ?? []).map((d) => (d.id === dish.id ? { ...d, available } : d)));
    notify(available ? `Đã bật lại ${dish.name}.` : `Đã tắt đặt ${dish.name}. Khách thấy Hết món.`);
  };
  return {
    busy,
    dishes,
    error,
    query,
    setQuery,
    group,
    setGroup,
    filter,
    setFilter,
    confirm,
    setConfirm,
    groups,
    soldOut,
    shown,
    toggle,
  };
}
