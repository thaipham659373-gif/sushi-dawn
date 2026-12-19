'use client';

import { Status, useMenu } from '@/controllers/manager/use-menu';
import { Archive, ArchiveRestore, FolderTree, Pencil, Plus, Search, X } from 'lucide-react';
import Link from 'next/link';
import ui from '@/views/shared/ui.module.css';
import { DishThumb } from '@/views/manager/menu/DishThumb';
import styles from '@/views/manager/menu/menu.module.css';

// M14 · Thực đơn buffet: món xếp theo nhóm, tìm theo tên, lọc nhóm và trạng thái.
// - Còn/Hết chỉ xem (nhân viên bật/tắt theo bếp ở web nhân viên).
// - Món đã có lịch sử không xóa hẳn: "Lưu trữ" ngừng hiện và ngừng nhận đơn mới, đơn cũ giữ nguyên.
const STATUS: { key: Status; label: string }[] = [
  { key: 'active', label: 'Đang dùng' },
  { key: 'archived', label: 'Đã lưu trữ' },
  { key: 'all', label: 'Tất cả' },
];

export function MenuScreen({ savedId }: { savedId: string | null }) {
  const {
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
  } = useMenu({ savedId });
  // Món vừa lưu: cuộn tới thẻ của nó một lần.
  // Xếp theo thứ tự nhóm; trong nhóm theo thứ tự hiển thị rồi tên.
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
