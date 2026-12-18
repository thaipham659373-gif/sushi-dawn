'use client';

import { useGroups } from '@/controllers/manager/use-groups';
import styles from '@/views/manager/menu-groups/groups.module.css';
import ui from '@/views/shared/ui.module.css';
import { Archive, ArchiveRestore, ArrowLeft, Pencil, Plus } from 'lucide-react';
import Link from 'next/link';

// M16 · Quản lý nhóm món: thêm nhóm, đổi tên / thứ tự, lưu trữ hoặc khôi phục.
// Không xóa hẳn nhóm (món và đơn cũ vẫn tham chiếu). Nhóm lưu trữ thì món trong nhóm không hiện cho
// khách; muốn giữ món thì chuyển món sang nhóm khác ở màn Sửa món trước.

export function GroupsScreen() {
  const {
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
  } = useGroups();
  return (
    <div className={ui.page}>
      <Link href="/quan-ly/thuc-don" className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" />
        Thực đơn
      </Link>
      <header className={ui.head}>
        <p className={ui.eyebrow}>THỰC ĐƠN</p>
        <h1>Quản lý nhóm món</h1>
        <p className={ui.sub}>Thêm nhóm, đổi tên, đổi thứ tự hoặc lưu trữ nhóm không dùng nữa</p>
      </header>

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}

      <div className={styles.columns}>
        <section className={`${ui.box} ${styles.table}`} aria-busy={!groups}>
          <div className={`${styles.row} ${styles.rowHead}`} aria-hidden="true">
            <span>Nhóm</span>
            <span>Thứ tự</span>
            <span>Số món</span>
            <span>Tình trạng</span>
            <span />
          </div>
          {!groups && !error ? <p className={styles.empty}>Đang tải…</p> : null}
          {groups && !groups.length ? <p className={styles.empty}>Chưa có nhóm nào.</p> : null}
          {groups?.map((g) => {
            const c = counts.get(g.id) ?? { active: 0, archived: 0 };
            const editingRow = edit?.id === g.id;
            return (
              <div key={g.id} className={`${styles.rowWrap} ${g.active ? '' : styles.rowOff}`}>
                {editingRow ? (
                  <form
                    className={styles.editRow}
                    onSubmit={(e) => {
                      e.preventDefault();
                      saveEdit(g);
                    }}
                  >
                    <label className={styles.inline}>
                      Tên nhóm
                      <input
                        value={edit.name}
                        onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                        maxLength={500}
                        autoFocus
                      />
                    </label>
                    <label className={`${styles.inline} ${styles.inlineShort}`}>
                      Thứ tự
                      <input
                        className="num"
                        value={edit.sortOrder}
                        onChange={(e) =>
                          setEdit({ ...edit, sortOrder: e.target.value.replace(/\D/g, '').slice(0, 6) })
                        }
                        inputMode="numeric"
                      />
                    </label>
                    <div className={styles.actions}>
                      <button type="submit" className="btn" disabled={!!busy}>
                        {busy === 'patch' ? 'Đang lưu…' : 'Lưu'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => {
                          setEdit(null);
                          setRowError('');
                        }}
                        disabled={!!busy}
                      >
                        Hủy
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className={styles.row}>
                    <span className={styles.name}>{g.name}</span>
                    <span className="num">{g.sortOrder}</span>
                    <span className={styles.count}>
                      {c.active} món{c.archived ? ` · ${c.archived} đã lưu trữ` : ''}
                    </span>
                    <span>
                      {g.active ? (
                        <span className={`${ui.chip} ${ui.green}`}>
                          <i aria-hidden="true" />
                          Đang dùng
                        </span>
                      ) : (
                        <span className={`${ui.chip} ${ui.gray}`}>Đã lưu trữ</span>
                      )}
                    </span>
                    <span className={styles.actions}>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => {
                          setConfirming(null);
                          setRowError('');
                          setEdit({ id: g.id, name: g.name, sortOrder: String(g.sortOrder) });
                        }}
                      >
                        <Pencil size={15} aria-hidden="true" />
                        Sửa
                      </button>
                      <button
                        type="button"
                        className={`btn btn-ghost ${g.active ? styles.dangerGhost : ''}`}
                        onClick={() => {
                          setEdit(null);
                          setRowError('');
                          setConfirming(g.id);
                        }}
                      >
                        {g.active ? (
                          <Archive size={15} aria-hidden="true" />
                        ) : (
                          <ArchiveRestore size={15} aria-hidden="true" />
                        )}
                        {g.active ? 'Lưu trữ' : 'Khôi phục'}
                      </button>
                    </span>
                  </div>
                )}

                {confirming === g.id ? (
                  <div className={g.active ? styles.confirmDanger : styles.confirm}>
                    <p>
                      {g.active
                        ? c.active
                          ? `Lưu trữ nhóm "${g.name}"? ${c.active} món trong nhóm sẽ không hiện cho khách cho tới khi khôi phục nhóm. Muốn giữ món nào thì chuyển món đó sang nhóm khác ở màn Sửa món trước.`
                          : `Lưu trữ nhóm "${g.name}"? Nhóm không còn món đang dùng.`
                        : `Khôi phục nhóm "${g.name}"? Các món đang dùng trong nhóm hiện lại cho khách; món đang hết vẫn giữ trạng thái Hết.`}
                    </p>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={`btn ${g.active ? styles.dangerBtn : ''}`}
                        onClick={() =>
                          void patch(
                            g,
                            { active: !g.active },
                            g.active ? `Đã lưu trữ nhóm "${g.name}".` : `Đã khôi phục nhóm "${g.name}".`,
                          )
                        }
                        disabled={!!busy}
                      >
                        {busy === 'patch'
                          ? 'Đang lưu…'
                          : g.active
                            ? 'Xác nhận lưu trữ'
                            : 'Xác nhận khôi phục'}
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
                ) : null}
                {(editingRow || confirming === g.id) && rowError ? (
                  <p className={`${ui.error} ${styles.rowError}`} role="alert">
                    {rowError}
                  </p>
                ) : null}
              </div>
            );
          })}
        </section>

        <form className={`${ui.box} ${styles.addBox}`} onSubmit={add} noValidate>
          <h2>Thêm nhóm mới</h2>
          <p className={ui.boxText}>
            Ví dụ: Món ăn kèm, Tráng miệng. Thêm nhóm không tự tạo món hay giá riêng.
          </p>
          <label className={styles.inline}>
            Tên nhóm
            <input
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                setNewError('');
              }}
              maxLength={500}
              aria-invalid={(newTried && !newName.trim()) || undefined}
            />
          </label>
          {newTried && !newName.trim() ? (
            <small className={styles.bad}>Tên nhóm không được để trống.</small>
          ) : null}
          <label className={`${styles.inline} ${styles.inlineShort}`}>
            Thứ tự
            <input
              className="num"
              value={newSort}
              placeholder={String(nextSort)}
              onChange={(e) => setNewSort(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
            />
          </label>
          <small className={styles.hint}>Số nhỏ hiện trước. Để trống thì xếp cuối.</small>
          {newError ? (
            <p className={ui.error} role="alert">
              {newError}
            </p>
          ) : null}
          <button type="submit" className="btn" disabled={!!busy}>
            <Plus size={17} aria-hidden="true" />
            {busy === 'add' ? 'Đang thêm…' : 'Lưu nhóm mới'}
          </button>
        </form>
      </div>
    </div>
  );
}
