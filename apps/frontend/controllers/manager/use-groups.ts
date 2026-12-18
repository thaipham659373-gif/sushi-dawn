'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { useManagerCommand } from '@/controllers/manager/use-manager-command';
import { errorText } from '@/models/api';
import { loadDishes, loadGroups } from '@/models/manager/menu-data';
import * as MenuModel from '@/models/menu.model';
import type { Dish, MenuGroup } from '@/models/types/manager';
import { useCallback, useEffect, useMemo, useState } from 'react';

export type Edit = { id: string; name: string; sortOrder: string };

/** Controller của GroupsScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useGroups() {
  const { handleAuthError, notify } = useManager();
  const { run, busy } = useManagerCommand();
  const [groups, setGroups] = useState<MenuGroup[] | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [error, setError] = useState('');
  const [newName, setNewName] = useState('');
  const [newSort, setNewSort] = useState('');
  const [newTried, setNewTried] = useState(false);
  const [newError, setNewError] = useState('');
  const [edit, setEdit] = useState<Edit | null>(null);
  const [rowError, setRowError] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const [g, d] = await Promise.all([loadGroups(), loadDishes()]);
      setGroups(g.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'vi')));
      setDishes(d);
      setError('');
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    }
  }, [handleAuthError]);
  useEffect(() => {
    void load();
  }, [load]);
  const counts = useMemo(() => {
    const map = new Map<string, { active: number; archived: number }>();
    for (const d of dishes) {
      const c = map.get(d.menuGroupId) ?? { active: 0, archived: 0 };
      if (d.active) c.active += 1;
      else c.archived += 1;
      map.set(d.menuGroupId, c);
    }
    return map;
  }, [dishes]);
  const nextSort = groups ? Math.max(0, ...groups.map((g) => g.sortOrder)) + 1 : 1;
  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    setNewTried(true);
    setNewError('');
    const name = newName.trim();
    if (!name || busy) return;
    if (groups?.some((g) => g.name.trim().toLowerCase() === name.toLowerCase()))
      return setNewError(`Đã có nhóm "${name}".`);
    const result = await run(
      'add',
      MenuModel.createGroup({
        name,
        sortOrder: newSort === '' ? nextSort : Number(newSort),
      }),
    );
    if (result.error !== undefined) return setNewError(result.error);
    notify(`Đã thêm nhóm "${name}". Có thể chọn nhóm này khi thêm hoặc sửa món.`);
    setNewName('');
    setNewSort('');
    setNewTried(false);
    void load();
  };
  const patch = async (group: MenuGroup, body: Record<string, unknown>, done: string) => {
    setRowError('');
    const result = await run('patch', MenuModel.updateGroup(group.id, body), {
      'If-Match': group.etag ?? '',
    });
    if (result.error !== undefined) {
      if (result.status === 412 || result.status === 428) {
        await load();
        return setRowError('Nhóm vừa được đổi ở nơi khác. Đã tải lại, kiểm tra rồi làm lại.');
      }
      return setRowError(result.error);
    }
    setEdit(null);
    setConfirming(null);
    notify(done);
    void load();
  };
  const saveEdit = (group: MenuGroup) => {
    if (!edit) return;
    const name = edit.name.trim();
    const sortOrder = edit.sortOrder === '' ? group.sortOrder : Number(edit.sortOrder);
    if (!name) return setRowError('Tên nhóm không được để trống.');
    const body: Record<string, unknown> = {};
    if (name !== group.name) body.name = name;
    if (sortOrder !== group.sortOrder) body.sortOrder = sortOrder;
    if (!Object.keys(body).length) return setEdit(null);
    void patch(group, body, `Đã lưu nhóm "${name}".`);
  };
  return {
    busy,
    groups,
    error,
    newName,
    setNewName,
    newSort,
    setNewSort,
    newTried,
    newError,
    setNewError,
    edit,
    setEdit,
    rowError,
    setRowError,
    confirming,
    setConfirming,
    counts,
    nextSort,
    add,
    patch,
    saveEdit,
  };
}
