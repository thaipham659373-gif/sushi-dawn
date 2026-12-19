'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { useManagerCommand } from '@/controllers/manager/use-manager-command';
import { errorText } from '@/models/api';
import { loadDishes, loadGroups } from '@/models/manager/menu-data';
import * as MenuModel from '@/models/menu.model';
import type { Dish, DishDetail, MenuGroup } from '@/models/types/manager';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

export type Form = {
  name: string;
  groupId: string;
  portionSpec: string;
  description: string;
  sortOrder: string;
};

export const empty: Form = {
  name: '',
  groupId: '',
  portionSpec: '',
  description: '',
  sortOrder: '',
};

export const fromDish = (d: Dish): Form => ({
  name: d.name,
  groupId: d.menuGroupId,
  portionSpec: d.portionSpec,
  description: d.description ?? '',
  sortOrder: String(d.sortOrder),
});

/** Controller của DishEditor: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useDishEditor({ dishId }: { dishId?: string }) {
  const router = useRouter();
  const { handleAuthError, notify } = useManager();
  const { run, busy } = useManagerCommand();
  const editing = !!dishId;
  const [groups, setGroups] = useState<MenuGroup[] | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [detail, setDetail] = useState<DishDetail | null>(null);
  const [form, setForm] = useState<Form>(empty);
  const [sortTouched, setSortTouched] = useState(false);
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [confirmArchive, setConfirmArchive] = useState(false);
  const loadDetail = useCallback(async () => {
    if (!dishId) return null;
    const d = await MenuModel.dishDetail(dishId);
    setDetail(d);
    return d;
  }, [dishId]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [g, list, d] = await Promise.all([
          loadGroups(),
          editing ? Promise.resolve([] as Dish[]) : loadDishes(),
          loadDetail(),
        ]);
        if (cancelled) return;
        setGroups(g);
        setDishes(list);
        if (d) setForm(fromDish(d.dish));
      } catch (e) {
        if (!cancelled && !handleAuthError(e)) setLoadError(errorText(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editing, loadDetail, handleAuthError]);
  const set = (patch: Partial<Form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setError('');
  };
  useEffect(() => {
    if (editing || sortTouched || !form.groupId) return;
    const max = Math.max(0, ...dishes.filter((d) => d.menuGroupId === form.groupId).map((d) => d.sortOrder));
    setForm((f) => ({ ...f, sortOrder: String(max + 1) }));
  }, [editing, sortTouched, form.groupId, dishes]);
  const sorted = (groups ?? []).slice().sort((a, b) => a.sortOrder - b.sortOrder);
  const options = sorted.filter((g) => g.active || g.id === detail?.dish.menuGroupId);
  const name = form.name.trim();
  const spec = form.portionSpec.trim();
  const sortOrder = Number(form.sortOrder);
  const problems = {
    name: !name ? 'Vui lòng nhập tên món.' : '',
    group: !form.groupId ? 'Vui lòng chọn nhóm món.' : '',
    spec: !spec ? 'Vui lòng nhập quy cách phần.' : '',
    sort:
      form.sortOrder !== '' && (!Number.isInteger(sortOrder) || sortOrder < 0)
        ? 'Thứ tự là số nguyên từ 0 trở lên.'
        : '',
  };
  const missing = Object.values(problems).filter(Boolean);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setTried(true);
    setError('');
    if (missing.length || busy) return;
    const description = form.description.trim() || null;
    const order = form.sortOrder === '' ? 0 : sortOrder;

    if (!editing) {
      const created = await run<Dish>(
        'save',
        MenuModel.createDish({
          groupId: form.groupId,
          name,
          description,
          portionUnit: 'phần',
          portionSpec: spec,
          sortOrder: order,
        }),
      );
      if (created.error !== undefined) return setError(created.error);
      const id = created.data.id;
      if (pendingImage) {
        const failed = await uploadImage(id, pendingImage);
        if (failed)
          notify(`Đã thêm món nhưng chưa lưu được ảnh: ${failed} Mở "Sửa món" để thử lại.`, 'error');
      }
      router.push('/quan-ly/thuc-don?luu=' + id);
      return;
    }

    if (!detail) return;
    const old = detail.dish;
    const patch: Record<string, unknown> = {};
    if (name !== old.name) patch.name = name;
    if (form.groupId !== old.menuGroupId) patch.groupId = form.groupId;
    if (spec !== old.portionSpec) patch.portionSpec = spec;
    if (description !== (old.description ?? null)) patch.description = description;
    if (order !== old.sortOrder) patch.sortOrder = order;
    if (!Object.keys(patch).length) return setError('Chưa có thay đổi nào để lưu.');
    const result = await run('save', MenuModel.updateDish(old.id, patch), {
      'If-Match': detail.etag,
    });
    if (result.error !== undefined) {
      if (result.status === 412 || result.status === 428) {
        const fresh = await loadDetail().catch(() => null);
        if (fresh) setForm(fromDish(fresh.dish));
        return setError('Món vừa được sửa ở nơi khác. Đã tải lại bản mới nhất, kiểm tra rồi lưu lại.');
      }
      return setError(result.error);
    }
    router.push('/quan-ly/thuc-don?luu=' + old.id);
  };
  /** QL18: tải ảnh lên. Trả câu lỗi hoặc null. */
  const uploadImage = async (id: string, file: File): Promise<string | null> => {
    let etag: string;
    try {
      etag = (await MenuModel.dishDetail(id)).etag;
    } catch (e) {
      handleAuthError(e);
      return errorText(e);
    }
    const body = new FormData();
    body.append('file', file);
    const result = await run(
      'image',
      MenuModel.setDishImage(id, body),
      { 'If-Match': etag },
      [file.name, file.size, file.lastModified].join(':'),
    );
    return result.error ?? null;
  };
  const removeImage = async (): Promise<string | null> => {
    if (!detail) return null;
    const result = await run('image', MenuModel.removeDishImage(detail.dish.id), {
      'If-Match': detail.etag,
    });
    if (result.error !== undefined) return result.error;
    await loadDetail().catch(() => null);
    notify('Đã gỡ ảnh món.');
    return null;
  };
  const setActive = async (active: boolean) => {
    if (!detail) return;
    const result = await run('archive', MenuModel.updateDish(detail.dish.id, { active }), {
      'If-Match': detail.etag,
    });
    if (result.error !== undefined) {
      if (result.status === 412 || result.status === 428) await loadDetail().catch(() => null);
      return setError(result.error);
    }
    setConfirmArchive(false);
    notify(active ? 'Đã khôi phục món.' : 'Đã lưu trữ món.');
    await loadDetail().catch(() => null);
  };
  const dish = detail?.dish;
  const title = editing ? (dish ? `Sửa món · ${dish.name}` : 'Sửa món') : 'Thêm món mới';
  return {
    notify,
    busy,
    editing,
    groups,
    detail,
    form,
    setSortTouched,
    pendingImage,
    setPendingImage,
    tried,
    error,
    loadError,
    confirmArchive,
    setConfirmArchive,
    loadDetail,
    set,
    options,
    name,
    spec,
    sortOrder,
    problems,
    missing,
    save,
    uploadImage,
    removeImage,
    setActive,
    dish,
    title,
  };
}
