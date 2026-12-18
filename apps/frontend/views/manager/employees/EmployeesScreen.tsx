'use client';

import { Filter, useEmployees } from '@/controllers/manager/use-employees';
import { CreatePanel } from '@/views/manager/employees/CreatePanel';
import styles from '@/views/manager/employees/employees.module.css';
import { ManagePanel } from '@/views/manager/employees/ManagePanel';
import { CopyButton } from '@/views/manager/shared/CopyButton';
import ui from '@/views/shared/ui.module.css';
import { Search, UserPlus, X } from 'lucide-react';

// M23 · Tài khoản nhân viên: tìm theo tên / tên đăng nhập, lọc trạng thái, bảng (thẻ trên màn hẹp).
// Bảng điều khiển bên phải: tạo tài khoản (CreatePanel) hoặc quản trị một tài khoản (ManagePanel).
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'active', label: 'Đang hoạt động' },
  { key: 'locked', label: 'Đã khóa' },
];

const dayTime = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function EmployeesScreen() {
  const {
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
  } = useEmployees();
  // Gõ tìm kiếm: chờ 300 ms mới gọi API.
  return (
    <div className={ui.page}>
      <header className={ui.head}>
        <p className={ui.eyebrow}>QUẢN TRỊ & BÁO CÁO</p>
        <div className={ui.headRow}>
          <div>
            <h1>Tài khoản nhân viên</h1>
            <p className={ui.sub}>Mỗi nhân viên một tài khoản · Giữ đúng người thực hiện</p>
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setCreated(null);
              open({ mode: 'create' });
            }}
          >
            <UserPlus size={17} aria-hidden="true" />
            Tạo tài khoản nhân viên
          </button>
        </div>
      </header>

      {created ? (
        <div className={styles.created} role="status">
          <div>
            <strong>
              Đã tạo tài khoản {created.displayName} · {created.username}
            </strong>
            <p>
              Mật khẩu ban đầu <code className="num">{created.password}</code> chỉ hiện lần này. Đưa trực tiếp
              cho nhân viên; nhân viên đăng nhập ở <code>/nhan-vien</code> trong mạng quán.
            </p>
          </div>
          <CopyButton text={created.password} label="Chép mật khẩu" />
          <button type="button" className={styles.close} onClick={() => setCreated(null)} aria-label="Ẩn">
            <X size={18} />
          </button>
        </div>
      ) : null}

      <div className={`${styles.columns} ${panel ? styles.withPanel : ''}`}>
        <div className={styles.listCol}>
          <div className={styles.toolbar}>
            <label className={styles.search}>
              <Search size={17} aria-hidden="true" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm theo tên hoặc tên đăng nhập"
                aria-label="Tìm tài khoản"
              />
            </label>
            <div className={`${ui.tabs} ${styles.filters}`} role="group" aria-label="Trạng thái">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={filter === f.key ? ui.tabOn : ui.tab}
                  aria-pressed={filter === f.key}
                  onClick={() => setFilter(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {error ? (
            <p className={ui.error} role="alert">
              {error}
            </p>
          ) : null}

          <section className={`${ui.box} ${styles.table}`} aria-busy={!items}>
            <div className={`${styles.row} ${styles.rowHead}`} aria-hidden="true">
              <span>Tên hiển thị</span>
              <span>Tên đăng nhập</span>
              <span>Trạng thái</span>
              <span>Tạo ngày</span>
              <span />
            </div>
            {!items ? <p className={styles.empty}>Đang tải…</p> : null}
            {items && !items.length ? (
              <p className={styles.empty}>
                {search || filter !== 'all'
                  ? 'Không có tài khoản nào khớp.'
                  : 'Chưa có tài khoản nhân viên. Bấm "Tạo tài khoản nhân viên" để thêm người đầu tiên.'}
              </p>
            ) : null}
            {items?.map((e) => {
              const selected = panel?.mode === 'manage' && panel.employee.id === e.id;
              return (
                <div key={e.id} className={`${styles.row} ${selected ? styles.rowOn : ''}`}>
                  <span className={styles.name}>{e.displayName}</span>
                  <span className={styles.user}>{e.username}</span>
                  <span>
                    <span className={`${ui.chip} ${e.active ? ui.green : ui.amber}`}>
                      <i aria-hidden="true" />
                      {e.active ? 'Hoạt động' : 'Đã khóa'}
                    </span>
                  </span>
                  <span className={`${styles.date} num`}>{dayTime.format(new Date(e.createdAt))}</span>
                  <span className={styles.action}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => {
                        setCreated(null);
                        open({ mode: 'manage', employee: e });
                      }}
                    >
                      {e.active ? 'Sửa / quản trị' : 'Mở khóa / sửa'}
                    </button>
                  </span>
                </div>
              );
            })}
            {nextCursor ? (
              <button type="button" className={styles.more} onClick={() => void loadMore()}>
                Xem thêm
              </button>
            ) : null}
          </section>
          <p className={styles.foot}>
            {counts}
            {counts ? ' · ' : ''}Không có tài khoản dùng chung. Quản lý không có quyền phục vụ hay thu tiền.
          </p>
        </div>

        {panel ? (
          <div className={styles.panelCol} ref={panelRef}>
            {panel.mode === 'create' ? (
              <CreatePanel
                onClose={() => setPanel(null)}
                onCreated={(c) => {
                  setCreated(c);
                  setPanel(null);
                  setSearchInput('');
                  setFilter('all');
                  void load();
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            ) : (
              <ManagePanel
                employee={panel.employee}
                onClose={() => setPanel(null)}
                refresh={refreshManaged}
              />
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
