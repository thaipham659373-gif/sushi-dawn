'use client';

import { Archive, ArchiveRestore, FolderTree, Pencil, Plus, Search, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import type { Dish, DishDetail, MenuGroup } from '@/lib/manager-types';
import { useManager } from '../ManagerProvider';
import { useManagerCommand } from '../use-manager-command';
import ui from '@/components/noi-bo/ui.module.css';
import { DishThumb } from './DishThumb';
import { fold, loadDishes, loadGroups } from './menu-data';
import styles from './menu.module.css';

// M14 · Thực đơn buffet: món xếp theo nhóm, tìm theo tên, lọc nhóm và trạng thái.
// - Còn/Hết chỉ xem (nhân viên bật/tắt theo bếp ở web nhân viên).
// - Món đã có lịch sử không xóa hẳn: "Lưu trữ" ngừng hiện và ngừng nhận đơn mới, đơn cũ giữ nguyên.

type Status = 'active' | 'archived' | 'all';
const STATUS: { key: Status; label: string }[] = [
  { key: 'active', label: 'Đang dùng' },
  { key: 'archived', label: 'Đã lưu trữ' },
  { key: 'all', label: 'Tất cả' },
];

export function MenuScreen({ savedId }: { savedId: string | null }) {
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

  // Món vừa lưu: cuộn tới thẻ của nó một lần.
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

  // Xếp theo thứ tự nhóm; trong nhóm theo thứ tự hiển thị rồi tên.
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
      detail = await api<DishDetail>('GET', `/manager/menu/dishes/${dish.id}`);
    } catch (e) {
      if (!handleAuthError(e)) notify(errorText(e), 'error');
      return;
    }
    const result = await run(
      'archive',
      'PATCH',
      `/manager/menu/dishes/${dish.id}`,
      { active },
      {
        'If-Match': detail.etag,
      },
    );
    if (result.error !== undefined) return notify(result.error, 'error');
    setConfirming(null);
    notify(active ? `Đã khôi phục "${dish.name}".` : `Đã lưu trữ "${dish.name}".`);
    void load();
  };

  return (
    <div className={ui.page}>
      <header className={ui.head}>
        <p className={ui.eyebrow}>QUẢN TRỊ & BÁO CÁO</p>
        <div className={ui.headRow}>
          <div>
            <h1>Thực đơn buffet</h1>
            <p className={ui.sub}>
              {dishes && groups
                ? `${activeCount} món đang dùng · ${groups.filter((g) => g.active).length} nhóm · ${soldOut} món đang hết theo bếp`
                : 'Gọi theo phần cố định · Không có giá riêng từng món'}
            </p>
          </div>
          <div className={styles.headButtons}>
            <Link href="/quan-ly/thuc-don/nhom" className="btn btn-ghost">
              <FolderTree size={17} aria-hidden="true" />
              Quản lý nhóm món
            </Link>
            <Link href="/quan-ly/thuc-don/mon-moi" className="btn">
              <Plus size={17} aria-hidden="true" />
              Thêm món
            </Link>
          </div>
        </div>
      </header>

      {savedDish ? (
        <div className={styles.saved} role="status">
          <span>
            Đã lưu món <b>{savedDish.name}</b>. Khách thấy thay đổi ở lần tải thực đơn tiếp theo; đơn đã gọi
            giữ nguyên tên và quy cách lúc đặt.
          </span>
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => {
              setSaved(null);
              router.replace('/quan-ly/thuc-don');
            }}
            aria-label="Ẩn"
          >
            <X size={17} />
          </button>
        </div>
      ) : null}

      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Search size={17} aria-hidden="true" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên món"
            aria-label="Tìm món"
          />
        </label>
        <select
          className={styles.select}
          value={groupId}
          onChange={(e) => setGroupId(e.target.value)}
          aria-label="Nhóm món"
        >
          <option value="">Tất cả nhóm</option>
          {(groups ?? [])
            .slice()
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
                {g.active ? '' : ' (đã lưu trữ)'}
              </option>
            ))}
        </select>
        <div className={`${ui.tabs} ${styles.status}`} role="group" aria-label="Trạng thái món">
          {STATUS.map((s) => (
            <button
              key={s.key}
              type="button"
              className={status === s.key ? ui.tabOn : ui.tab}
              aria-pressed={status === s.key}
              onClick={() => setStatus(s.key)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}
      {!dishes && !error ? <p className={ui.boxText}>Đang tải thực đơn…</p> : null}
      {dishes && !sections.length ? (
        <p className={`${ui.box} ${styles.empty}`}>
          {search || groupId || status !== 'active'
            ? 'Không có món nào khớp bộ lọc.'
            : 'Chưa có món nào. Bấm "Thêm món" để bắt đầu.'}
        </p>
      ) : null}

      {sections.map(({ group, items }) => (
        <section key={group.id} className={styles.section} aria-label={group.name}>
          <h2 className={styles.groupTitle}>
            {group.name}
            <small>{items.length} món</small>
            {!group.active ? (
              <span className={`${ui.chip} ${ui.gray}`}>Nhóm đã lưu trữ · khách không thấy</span>
            ) : null}
          </h2>
          <div className={`${styles.grid} stagger`}>
            {items.map((d) => (
              <article
                key={d.id}
                id={'mon-' + d.id}
                className={`${styles.card} ${d.active ? '' : styles.cardArchived} ${saved === d.id ? styles.cardSaved : ''}`}
              >
                <div className={styles.cardMain}>
                  <DishThumb src={d.imageUrl} alt={d.name} />
                  <div className={styles.cardText}>
                    <h3>{d.name}</h3>
                    <p className={styles.spec}>Phần · {d.portionSpec}</p>
                    {d.description ? <p className={styles.desc}>{d.description}</p> : null}
                    <div className={styles.chips}>
                      {d.active ? (
                        d.available ? (
                          <span className={`${ui.chip} ${ui.green}`}>
                            <i aria-hidden="true" />
                            Còn món
                          </span>
                        ) : (
                          <span className={`${ui.chip} ${ui.amber}`}>
                            <i aria-hidden="true" />
                            Hết món
                          </span>
                        )
                      ) : (
                        <span className={`${ui.chip} ${ui.gray}`}>Đã lưu trữ</span>
                      )}
                      {!d.imageUrl ? <span className={styles.noImage}>Chưa có ảnh</span> : null}
                    </div>
                  </div>
                </div>

                {confirming === d.id ? (
                  <div className={d.active ? styles.confirmDanger : styles.confirm}>
                    <p>
                      {d.active
                        ? 'Lưu trữ món này? Món ngừng hiện trên thực đơn khách và không nhận đơn mới; đơn cũ giữ nguyên.'
                        : 'Khôi phục món? Món trở lại thực đơn với trạng thái Còn/Hết như trước; nhân viên kiểm tra lại với bếp.'}
                    </p>
                    <div className={styles.cardActions}>
                      <button
                        type="button"
                        className={`btn ${d.active ? styles.dangerBtn : ''}`}
                        onClick={() => void setActive(d, !d.active)}
                        disabled={!!busy}
                      >
                        {busy ? 'Đang lưu…' : d.active ? 'Xác nhận lưu trữ' : 'Xác nhận khôi phục'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => setConfirming(null)}
                        disabled={!!busy}
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className={styles.cardActions}>
                    <Link href={`/quan-ly/thuc-don/${d.id}`} className="btn btn-ghost">
                      <Pencil size={16} aria-hidden="true" />
                      Sửa món
                    </Link>
                    <button
                      type="button"
                      className={`btn btn-ghost ${d.active ? styles.dangerGhost : ''}`}
                      onClick={() => setConfirming(d.id)}
                    >
                      {d.active ? (
                        <Archive size={16} aria-hidden="true" />
                      ) : (
                        <ArchiveRestore size={16} aria-hidden="true" />
                      )}
                      {d.active ? 'Lưu trữ' : 'Khôi phục'}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
