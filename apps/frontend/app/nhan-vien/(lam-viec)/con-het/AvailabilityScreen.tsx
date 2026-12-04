'use client';

import { Info, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import type { AvailabilityDish, Page } from '@/lib/staff-types';
import { useStaff } from '../StaffProvider';
import ui from '../ui.module.css';
import { useCommand } from '../use-command';
import styles from './availability.module.css';

// S24 · Tình trạng còn / hết món (NV22, NV23). Nhân viên bật/tắt đặt món theo xác nhận của bếp.
// Món hết vẫn hiện trên menu khách với nhãn Hết món. Bật lại phải xác nhận bếp phục vụ được (S54).
// Món quản lý đã ngừng (active=false) không bật được ở đây. Không sửa tên, ảnh, giá.

type Filter = 'all' | 'on' | 'off';

/** Bỏ dấu tiếng Việt để tìm "ca hoi" ra "Cá hồi". */
const plain = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

export function AvailabilityScreen() {
  const { version } = useStaff();
  const { run, busy, notify } = useCommand();
  const [dishes, setDishes] = useState<AvailabilityDish[] | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      // Thực đơn có thể hơn 100 món: đọc hết các trang.
      const all: AvailabilityDish[] = [];
      let cursor: string | null = null;
      do {
        const page: Page<AvailabilityDish> = await api<Page<AvailabilityDish>>(
          'GET',
          '/staff/menu/availability?limit=100' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''),
        );
        all.push(...page.items);
        cursor = page.nextCursor;
      } while (cursor && all.length < 1000);
      setDishes(all);
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, version]);
  useEffect(() => {
    const timer = window.setInterval(() => void load(), 20_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const groups = useMemo(() => [...new Set((dishes ?? []).map((d) => d.groupName ?? 'Khác'))], [dishes]);
  const soldOut = (dishes ?? []).filter((d) => d.active && !d.available).length;
  const shown = (dishes ?? []).filter(
    (d) =>
      (!group || (d.groupName ?? 'Khác') === group) &&
      (filter === 'all' || (filter === 'on' ? d.active && d.available : !d.available || !d.active)) &&
      (!query.trim() || plain(d.name).includes(plain(query.trim()))),
  );

  const toggle = async (dish: AvailabilityDish) => {
    const available = !dish.available;
    const ok = await run('toggle:' + dish.id, 'PATCH', `/staff/menu/dishes/${dish.id}/availability`, {
      available,
      reason: available ? 'Bếp xác nhận phục vụ lại được' : 'Bếp báo hết món',
    });
    setConfirm(null);
    if (!ok) return;
    setDishes((list) => (list ?? []).map((d) => (d.id === dish.id ? { ...d, available } : d)));
    notify(available ? `Đã bật lại ${dish.name}.` : `Đã tắt đặt ${dish.name}. Khách thấy Hết món.`);
  };

  return (
    <div className={ui.page}>
      <header className={`${ui.head} ${ui.headRow}`}>
        <div>
          <p className={ui.eyebrow}>PHỤC VỤ &amp; VẬN HÀNH</p>
          <h1>Tình trạng còn / hết món</h1>
          <p className={ui.sub}>Nhân viên bật / tắt đặt món theo khả năng của bếp</p>
        </div>
        {soldOut ? (
          <span className={`${ui.chip} ${ui.amber}`}>
            <i aria-hidden="true" />
            {soldOut} món hết
          </span>
        ) : null}
      </header>

      <p className={ui.note}>
        <Info size={17} aria-hidden="true" />
        Món hết vẫn hiện trên menu khách với nhãn Hết món. Bật lại sau khi bếp xác nhận phục vụ được. Đơn đã
        nhận không tự hủy khi tắt món.
      </p>

      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Search size={17} aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm món (gõ không dấu cũng được)"
            aria-label="Tìm món"
          />
        </label>
        <select
          value={group}
          onChange={(e) => setGroup(e.target.value)}
          aria-label="Nhóm món"
          className={styles.select}
        >
          <option value="">Tất cả nhóm</option>
          {groups.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        <div className={ui.tabs} role="group" aria-label="Lọc trạng thái">
          {(
            [
              ['all', 'Tất cả'],
              ['on', 'Còn món'],
              ['off', 'Hết / ngừng'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              className={filter === value ? ui.tabOn : ui.tab}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}

      <section className={`${styles.list} stagger`} aria-busy={dishes === null}>
        <div className={styles.headRow} aria-hidden="true">
          <span>Món</span>
          <span>Nhóm</span>
          <span>Quy cách</span>
          <span>Trạng thái</span>
          <span />
        </div>
        {dishes === null ? (
          <p className={styles.empty}>Đang tải thực đơn…</p>
        ) : shown.length === 0 ? (
          <p className={styles.empty}>Không có món phù hợp.</p>
        ) : (
          shown.map((dish) => (
            <div key={dish.id} className={styles.row}>
              <span className={styles.name}>{dish.name}</span>
              {/* Trên máy tính `meta` không tạo khối riêng (display: contents) nên 3 ô vẫn là 3 cột;
                  trên điện thoại gom thành một dòng nhỏ dưới tên món. */}
              <span className={styles.meta}>
                <span className={styles.muted} data-label="Nhóm">
                  {dish.groupName ?? '—'}
                </span>
                <span data-label="Quy cách">{dish.portionSpec}</span>
                <span data-label="Trạng thái">
                  <span
                    className={`${ui.chip} ${!dish.active ? ui.gray : dish.available ? ui.green : ui.red}`}
                  >
                    <i aria-hidden="true" />
                    {!dish.active ? 'Quản lý đã ngừng' : dish.available ? 'Còn món' : 'Hết món'}
                  </span>
                </span>
              </span>
              <span className={styles.action}>
                {!dish.active ? null : confirm === dish.id ? (
                  <span className={styles.confirm}>
                    <span>{dish.available ? 'Bếp báo hết món này?' : 'Bếp đã xác nhận làm lại được?'}</span>
                    <button
                      type="button"
                      className={`btn ${dish.available ? styles.danger : ''}`}
                      onClick={() => void toggle(dish)}
                      disabled={!!busy}
                    >
                      {dish.available ? 'Tắt đặt' : 'Bật lại'}
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setConfirm(null)}>
                      Thôi
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    className={`btn btn-ghost ${dish.available ? '' : styles.on}`}
                    onClick={() => setConfirm(dish.id)}
                  >
                    {dish.available ? 'Tắt đặt món' : 'Bật lại món'}
                  </button>
                )}
              </span>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
