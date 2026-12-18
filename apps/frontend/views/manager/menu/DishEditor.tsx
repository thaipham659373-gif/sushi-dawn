'use client';

import { useDishEditor } from '@/controllers/manager/use-dish-editor';
import styles from '@/views/manager/menu/dish.module.css';
import { ImagePicker } from '@/views/manager/menu/ImagePicker';
import ui from '@/views/shared/ui.module.css';
import { Archive, ArchiveRestore, ArrowLeft, Info } from 'lucide-react';
import Link from 'next/link';

// M15 · Thêm / sửa món.
// - Tạo: QL15 (đơn vị luôn "phần"), ảnh đã chọn tải lên ngay sau đó (QL18).
// - Sửa: chỉ gửi trường đã đổi, kèm If-Match = ETag của lần đọc (QL16 → QL17). Lưu trữ / khôi phục
//   cũng qua QL17. Ảnh lưu riêng (QL18/QL19), không cần bấm "Lưu món".
// - Còn/Hết chỉ xem: nhân viên cập nhật theo bếp. Món mới server đặt sẵn Còn món.

export function DishEditor({ dishId }: { dishId?: string }) {
  const {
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
  } = useDishEditor({ dishId });
  // Món mới: thứ tự mặc định = cuối nhóm đã chọn.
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
