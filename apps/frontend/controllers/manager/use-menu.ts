'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { useManagerCommand } from '@/controllers/manager/use-manager-command';
import { errorText } from '@/models/api';
import { fold, loadDishes, loadGroups } from '@/models/manager/menu-data';
import * as MenuModel from '@/models/menu.model';
import type { Dish, DishDetail, MenuGroup } from '@/models/types/manager';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';

export type Status = 'active' | 'archived' | 'all';

/** Controller của MenuScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useMenu({ savedId }: { savedId: string | null }) {
  const router = useRouter();
  const { handleAuthError, notify } = useManager();
  const { run, busy } = useManagerCommand();
  const [groups, setGroups] = useState<MenuGroup[] | null>(null);
  const [dishes, setDishes] = useState<Dish[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [groupId, setGroupId] = useState('');
  const [status, setStatus] = useState<Status>('active');
  const [confirming, setConfirming] = useState<string | null>(null);
  const [saved, setSaved] = useState(savedId);
  const load = useCallback(async () => {
    try {
      const [g, d] = await Promise.all([loadGroups(), loadDishes()]);
      setGroups(g);
      setDishes(d);
      setError('');
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    }
  }, [handleAuthError]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!saved || !dishes) return;
    document.getElementById('mon-' + saved)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [saved, dishes]);
  const savedDish = saved ? dishes?.find((d) => d.id === saved) : undefined;
  const visible = useMemo(() => {
    if (!dishes) return [];
    const q = fold(search.trim());
    return dishes.filter(
      (d) =>
        (status === 'all' || (status === 'active' ? d.active : !d.active)) &&
        (!groupId || d.menuGroupId === groupId) &&
        (!q || fold(d.name).includes(q)),
    );
  }, [dishes, search, groupId, status]);
  const sections = useMemo(() => {
    const order = [...(groups ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
    return order
      .map((g) => ({
        group: g,
        items: visible.filter((d) => d.menuGroupId === g.id),
      }))
      .filter((s) => s.items.length);
  }, [groups, visible]);
  const activeCount = dishes?.filter((d) => d.active).length ?? 0;
  const soldOut = dishes?.filter((d) => d.active && !d.available).length ?? 0;
  const setActive = async (dish: Dish, active: boolean) => {
    // Lấy ETag mới nhất của món rồi mới đổi trạng thái (QL17 bắt buộc If-Match).
    let detail: DishDetail;
    try {
      detail = await MenuModel.dishDetail(dish.id);
    } catch (e) {
      if (!handleAuthError(e)) notify(errorText(e), 'error');
      return;
    }
    const result = await run('archive', MenuModel.updateDish(dish.id, { active }), {
      'If-Match': detail.etag,
    });
    if (result.error !== undefined) return notify(result.error, 'error');
    setConfirming(null);
    notify(active ? `Đã khôi phục "${dish.name}".` : `Đã lưu trữ "${dish.name}".`);
    void load();
  };
  return {
    router,
    busy,
    groups,
    dishes,
    error,
    search,
    setSearch,
    groupId,
    setGroupId,
    status,
    setStatus,
    confirming,
    setConfirming,
    saved,
    setSaved,
    savedDish,
    sections,
    activeCount,
    soldOut,
    setActive,
  };
}
