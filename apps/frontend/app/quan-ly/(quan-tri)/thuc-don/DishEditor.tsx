'use client';

import { Archive, ArchiveRestore, ArrowLeft, Info } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import type { Dish, DishDetail, MenuGroup } from '@/lib/manager-types';
import { useManager } from '../ManagerProvider';
import { useManagerCommand } from '../use-manager-command';
import ui from '@/components/noi-bo/ui.module.css';
import styles from './dish.module.css';
import { ImagePicker } from './ImagePicker';
import { loadDishes, loadGroups } from './menu-data';

// M15 · Thêm / sửa món.
// - Tạo: QL15 (đơn vị luôn "phần"), ảnh đã chọn tải lên ngay sau đó (QL18).
// - Sửa: chỉ gửi trường đã đổi, kèm If-Match = ETag của lần đọc (QL16 → QL17). Lưu trữ / khôi phục
//   cũng qua QL17. Ảnh lưu riêng (QL18/QL19), không cần bấm "Lưu món".
// - Còn/Hết chỉ xem: nhân viên cập nhật theo bếp. Món mới server đặt sẵn Còn món.

type Form = { name: string; groupId: string; portionSpec: string; description: string; sortOrder: string };
const empty: Form = { name: '', groupId: '', portionSpec: '', description: '', sortOrder: '' };

const fromDish = (d: Dish): Form => ({
  name: d.name,
  groupId: d.menuGroupId,
  portionSpec: d.portionSpec,
  description: d.description ?? '',
  sortOrder: String(d.sortOrder),
});

export function DishEditor({ dishId }: { dishId?: string }) {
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
    const d = await api<DishDetail>('GET', `/manager/menu/dishes/${dishId}`);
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

  // Món mới: thứ tự mặc định = cuối nhóm đã chọn.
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
      const created = await run<Dish>('save', 'POST', '/manager/menu/dishes', {
        groupId: form.groupId,
        name,
        description,
        portionUnit: 'phần',
        portionSpec: spec,
        sortOrder: order,
      });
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
    const result = await run('save', 'PATCH', `/manager/menu/dishes/${old.id}`, patch, {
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
      etag = (await api<DishDetail>('GET', `/manager/menu/dishes/${id}`)).etag;
    } catch (e) {
      handleAuthError(e);
      return errorText(e);
    }
    const body = new FormData();
    body.append('file', file);
    const result = await run(
      'image',
      'PUT',
      `/manager/menu/dishes/${id}/image`,
      body,
      { 'If-Match': etag },
      [file.name, file.size, file.lastModified].join(':'),
    );
    return result.error ?? null;
  };

  const removeImage = async (): Promise<string | null> => {
    if (!detail) return null;
    const result = await run('image', 'DELETE', `/manager/menu/dishes/${detail.dish.id}/image`, undefined, {
      'If-Match': detail.etag,
    });
    if (result.error !== undefined) return result.error;
    await loadDetail().catch(() => null);
    notify('Đã gỡ ảnh món.');
    return null;
  };

  const setActive = async (active: boolean) => {
    if (!detail) return;
    const result = await run(
      'archive',
      'PATCH',
      `/manager/menu/dishes/${detail.dish.id}`,
      { active },
      {
        'If-Match': detail.etag,
      },
    );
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

  if (loadError)
    return (
      <div className={ui.page}>
        <Link href="/quan-ly/thuc-don" className={styles.back}>
          <ArrowLeft size={16} aria-hidden="true" />
          Thực đơn
        </Link>
        <p className={ui.error} role="alert">
          {loadError}
        </p>
      </div>
    );

  return (
    <div className={ui.page}>
      <Link href="/quan-ly/thuc-don" className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" />
        Thực đơn
      </Link>
      <header className={ui.head}>
        <p className={ui.eyebrow}>THỰC ĐƠN</p>
        <div className={ui.headRow}>
          <div>
            <h1>{title}</h1>
            <p className={ui.sub}>
              {editing
                ? dish
                  ? `Phiên bản nội dung ${dish.contentVersion} · Sửa chỉ áp dụng cho đơn mới`
                  : 'Đang tải…'
                : 'Gọi theo phần cố định · Ảnh không bắt buộc'}
            </p>
          </div>
          {dish && !dish.active ? <span className={`${ui.chip} ${ui.gray}`}>Đã lưu trữ</span> : null}
        </div>
      </header>

      {!groups ? <p className={ui.boxText}>Đang tải…</p> : null}

      {groups ? (
        <div className={styles.columns}>
          <form className={ui.box} onSubmit={save} noValidate aria-busy={busy === 'save'}>
            <h2>Thông tin món</h2>
            {tried && missing.length ? (
              <p className={ui.error} role="alert">
                Chưa lưu món: {missing.map((m) => m.replace('Vui lòng ', '').replace('.', '')).join(', ')}.
              </p>
            ) : null}

            <div className={styles.field}>
              <label htmlFor="dish-name">Tên món</label>
              <input
                id="dish-name"
                value={form.name}
                onChange={(e) => set({ name: e.target.value })}
                maxLength={500}
                aria-invalid={(tried && !!problems.name) || undefined}
              />
              <small className={tried && problems.name ? styles.bad : undefined}>
                {tried && problems.name ? problems.name : 'Tên khách nhìn thấy trên thực đơn.'}
              </small>
            </div>

            <div className={styles.field}>
              <label htmlFor="dish-group">Nhóm món</label>
              <select
                id="dish-group"
                value={form.groupId}
                onChange={(e) => set({ groupId: e.target.value })}
                aria-invalid={(tried && !!problems.group) || undefined}
              >
                <option value="">Chọn nhóm…</option>
                {options.map((g) => (
                  <option key={g.id} value={g.id} disabled={!g.active}>
                    {g.name}
                    {g.active ? '' : ' (đã lưu trữ)'}
                  </option>
                ))}
              </select>
              <small className={tried && problems.group ? styles.bad : undefined}>
                {tried && problems.group ? (
                  problems.group
                ) : (
                  <>
                    Chưa có nhóm phù hợp? <Link href="/quan-ly/thuc-don/nhom">Quản lý nhóm món</Link>
                  </>
                )}
              </small>
            </div>

            <div className={styles.pair}>
              <div className={styles.field}>
                <label htmlFor="dish-unit">Đơn vị</label>
                <input id="dish-unit" value="Phần" readOnly disabled />
                <small>Khách chọn số phần.</small>
              </div>
              <div className={styles.field}>
                <label htmlFor="dish-spec">Quy cách phần</label>
                <input
                  id="dish-spec"
                  value={form.portionSpec}
                  onChange={(e) => set({ portionSpec: e.target.value })}
                  placeholder="Ví dụ: 2 miếng/phần"
                  maxLength={500}
                  aria-invalid={(tried && !!problems.spec) || undefined}
                />
                <small className={tried && problems.spec ? styles.bad : undefined}>
                  {tried && problems.spec ? problems.spec : 'Số miếng / lượng cố định trong một phần.'}
                </small>
              </div>
            </div>

            <div className={styles.field}>
              <label htmlFor="dish-desc">Mô tả</label>
              <textarea
                id="dish-desc"
                value={form.description}
                onChange={(e) => set({ description: e.target.value })}
                rows={4}
                maxLength={2000}
              />
              <small>Không bắt buộc. Khách và nhân viên đều xem được, ví dụ nguyên liệu chính.</small>
            </div>

            <div className={styles.field}>
              <label htmlFor="dish-sort">Thứ tự hiển thị trong nhóm</label>
              <input
                id="dish-sort"
                className={`num ${styles.short}`}
                value={form.sortOrder}
                onChange={(e) => {
                  setSortTouched(true);
                  set({ sortOrder: e.target.value.replace(/\D/g, '').slice(0, 6) });
                }}
                inputMode="numeric"
                aria-invalid={(tried && !!problems.sort) || undefined}
              />
              <small>Số nhỏ hiện trước.</small>
            </div>

            {error ? (
              <p className={ui.error} role="alert">
                {error}
              </p>
            ) : null}

            <div className={styles.buttons}>
              <button type="submit" className="btn" disabled={!!busy || (editing && !detail)}>
                {busy === 'save'
                  ? 'Đang lưu…'
                  : editing
                    ? 'Lưu thay đổi'
                    : pendingImage
                      ? 'Lưu món và ảnh'
                      : 'Lưu món'}
              </button>
              <Link href="/quan-ly/thuc-don" className="btn btn-ghost">
                Hủy
              </Link>
            </div>
          </form>

          <aside className={styles.side}>
            {editing ? (
              dish ? (
                <ImagePicker
                  mode="edit"
                  name={dish.name}
                  currentUrl={dish.imageUrl}
                  busy={busy === 'image'}
                  onUpload={async (file) => {
                    const failed = await uploadImage(dish.id, file);
                    if (!failed) {
                      await loadDetail().catch(() => null);
                      notify('Đã lưu ảnh món.');
                    }
                    return failed;
                  }}
                  onRemove={removeImage}
                />
              ) : null
            ) : (
              <ImagePicker mode="create" name={form.name} onPick={setPendingImage} />
            )}

            <section className={ui.box}>
              <h2>Trạng thái phục vụ</h2>
              <p className={styles.serveRow}>
                {!editing || dish?.available ? (
                  <span className={`${ui.chip} ${ui.green}`}>
                    <i aria-hidden="true" />
                    Còn món
                  </span>
                ) : (
                  <span className={`${ui.chip} ${ui.amber}`}>
                    <i aria-hidden="true" />
                    Hết món
                  </span>
                )}
                <span>Chỉ xem</span>
              </p>
              <p className={ui.boxText}>
                Nhân viên bật/tắt Còn/Hết theo khả năng bếp ở web nhân viên. Món mới mặc định Còn món.
              </p>
            </section>

            {dish ? (
              <section className={ui.box}>
                <h2>{dish.active ? 'Lưu trữ món' : 'Khôi phục món'}</h2>
                {!confirmArchive ? (
                  <>
                    <p className={ui.boxText}>
                      {dish.active
                        ? 'Ngừng hiện trên thực đơn và ngừng nhận đơn mới. Không xóa đơn cũ hay quy cách đã ghi.'
                        : 'Đưa món trở lại thực đơn. Trạng thái Còn/Hết giữ như trước; nhân viên kiểm tra lại với bếp.'}
                    </p>
                    <button
                      type="button"
                      className={`btn btn-ghost ${dish.active ? styles.dangerGhost : ''}`}
                      onClick={() => setConfirmArchive(true)}
                      disabled={!!busy}
                    >
                      {dish.active ? (
                        <Archive size={17} aria-hidden="true" />
                      ) : (
                        <ArchiveRestore size={17} aria-hidden="true" />
                      )}
                      {dish.active ? 'Lưu trữ món' : 'Khôi phục món'}
                    </button>
                  </>
                ) : (
                  <div className={dish.active ? styles.confirmDanger : styles.confirm}>
                    <p>{dish.active ? `Lưu trữ "${dish.name}"?` : `Khôi phục "${dish.name}"?`}</p>
                    <div className={styles.imageButtons}>
                      <button
                        type="button"
                        className={`btn ${dish.active ? styles.dangerBtn : ''}`}
                        onClick={() => void setActive(!dish.active)}
                        disabled={!!busy}
                      >
                        {busy === 'archive'
                          ? 'Đang lưu…'
                          : dish.active
                            ? 'Xác nhận lưu trữ'
                            : 'Xác nhận khôi phục'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => setConfirmArchive(false)}
                        disabled={!!busy}
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                )}
              </section>
            ) : null}

            <p className={ui.note}>
              <Info size={18} aria-hidden="true" />
              Đơn đã gọi giữ tên và quy cách lúc đặt; sửa món chỉ áp dụng cho đơn mới. Ảnh không quyết định
              Còn/Hết. Buffet không có giá riêng từng món.
            </p>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
