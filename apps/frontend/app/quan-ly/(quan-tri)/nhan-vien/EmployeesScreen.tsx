'use client';

import { Search, UserPlus, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorText } from '@/lib/api';
import type { Employee, Page } from '@/lib/manager-types';
import { CopyButton } from '../CopyButton';
import { useManager } from '../ManagerProvider';
import ui from '@/components/noi-bo/ui.module.css';
import { CreatePanel, type Created } from './CreatePanel';
import styles from './employees.module.css';
import { ManagePanel } from './ManagePanel';

// M23 · Tài khoản nhân viên: tìm theo tên / tên đăng nhập, lọc trạng thái, bảng (thẻ trên màn hẹp).
// Bảng điều khiển bên phải: tạo tài khoản (CreatePanel) hoặc quản trị một tài khoản (ManagePanel).

type Filter = 'all' | 'active' | 'locked';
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

function query(filter: Filter, search: string, cursor?: string | null) {
  const q = new URLSearchParams({ limit: '100' });
  if (filter !== 'all') q.set('active', String(filter === 'active'));
  if (search) q.set('search', search);
  if (cursor) q.set('cursor', cursor);
  return '/manager/employees?' + q.toString();
}

export function EmployeesScreen() {
  const { handleAuthError } = useManager();
  const [filter, setFilter] = useState<Filter>('all');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<Employee[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<{ mode: 'create' } | { mode: 'manage'; employee: Employee } | null>(
    null,
  );
  const [created, setCreated] = useState<Created | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Gõ tìm kiếm: chờ 300 ms mới gọi API.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    try {
      const page = await api<Page<Employee>>('GET', query(filter, search));
      setItems(page.items);
      setNextCursor(page.nextCursor);
      setError('');
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    }
  }, [filter, search, handleAuthError]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadMore = async () => {
    if (!nextCursor) return;
    try {
      const page = await api<Page<Employee>>('GET', query(filter, search, nextCursor));
      setItems((list) => [...(list ?? []), ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    }
  };

  /** Tải lại danh sách và bản mới nhất (etag mới) của tài khoản đang mở. */
  const refreshManaged = useCallback(async () => {
    void load();
    if (panel?.mode !== 'manage') return;
    try {
      const page = await api<Page<Employee>>(
        'GET',
        '/manager/employees?limit=100&search=' + encodeURIComponent(panel.employee.username),
      );
      const fresh = page.items.find((e) => e.id === panel.employee.id);
      if (fresh) setPanel({ mode: 'manage', employee: fresh });
    } catch (e) {
      handleAuthError(e);
    }
  }, [load, panel, handleAuthError]);

  const open = (next: typeof panel) => {
    setPanel(next);
    // Màn hẹp: bảng điều khiển nằm trên danh sách → cuộn tới.
    window.setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const counts = items ? `${items.length}${nextCursor ? '+' : ''} tài khoản` : '';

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
