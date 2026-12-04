'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, errorText, isApiError } from '@/lib/api';
import { clock, guestDescription, minutesLeft } from '@/lib/format';
import type { Dish, OrderCreated, Page } from '@/lib/guest-types';
import { keys, readLocal, writeLocal } from '@/lib/local';
import { uuid } from '@/lib/uuid';
import { useGuest } from '../GuestProvider';
import styles from './menu.module.css';

// Màn thực đơn (thiết kế: khach-thuc-don.dc.html).
// - KH03 GET /guest/current/menu: 68 món, tải hết các trang rồi lọc/tìm ngay trên máy.
// - Giỏ chỉ nằm trên máy này (localStorage theo lượt), không gọi API khi bấm −/+.
// - KH05 POST /guest/current/orders: gửi giỏ thành một đơn. Idempotency-Key giữ nguyên khi
//   bấm gửi lại cùng nội dung (vd. rớt mạng) để không tạo đơn trùng; đổi giỏ thì đổi key.

type Cart = Record<string, number>;
const MAX_PER_DISH = 99;

const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/gi, 'd').toLowerCase();

export function MenuScreen() {
  const { session, csrf, now, notify, refresh, tableCode } = useGuest();
  const visitId = session.visit.id;
  const [dishes, setDishes] = useState<Dish[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('all');
  const [cart, setCartState] = useState<Cart>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const [note, setNoteState] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [tick, setTick] = useState(0);
  const orderKey = useRef<string | null>(null);

  // Mọi thay đổi giỏ/ghi chú → đơn mới → key mới.
  const setCart = useCallback(
    (update: (cart: Cart) => Cart) => {
      orderKey.current = null;
      setCartState((current) => {
        const next = update(current);
        writeLocal(keys.cart(visitId), Object.keys(next).length ? next : null);
        return next;
      });
    },
    [visitId],
  );
  const setNote = (value: string) => {
    orderKey.current = null;
    setNoteState(value);
  };

  useEffect(() => {
    setCartState(readLocal<Cart>(keys.cart(visitId)) ?? {});
  }, [visitId]);

  const loadMenu = useCallback(async () => {
    try {
      const all: Dish[] = [];
      let cursor: string | null = null;
      do {
        const page: Page<Dish> = await api<Page<Dish>>(
          'GET',
          '/guest/current/menu?limit=100' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''),
        );
        all.push(...page.items);
        cursor = page.nextCursor;
      } while (cursor);
      setDishes(all.filter((dish) => dish.active));
      setLoadError('');
    } catch (error) {
      if (isApiError(error, 401)) return void refresh();
      setLoadError(errorText(error));
    }
  }, [refresh]);

  // Tải lần đầu, tải lại mỗi phút (món hết/còn) và khi quay lại tab.
  useEffect(() => {
    void loadMenu();
    const timer = window.setInterval(loadMenu, 60_000);
    const onVisible = () => document.visibilityState === 'visible' && void loadMenu();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadMenu]);

  // Món vừa hết hoặc ngừng bán thì bỏ khỏi giỏ và báo khách.
  useEffect(() => {
    if (!dishes) return;
    const ok = new Set(dishes.filter((d) => d.available).map((d) => d.id));
    const removed = Object.keys(cart).filter((id) => !ok.has(id));
    if (removed.length) {
      setCart((current) => Object.fromEntries(Object.entries(current).filter(([id]) => ok.has(id))));
      notify(`${removed.length} món trong giỏ vừa hết, đã bỏ ra khỏi giỏ.`, { tone: 'error' });
    }
  }, [dishes]); // chỉ chạy khi thực đơn vừa tải lại

  // Đồng hồ "còn X phút"
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const left = useMemo(() => minutesLeft(session.visit.orderDeadline, now()), [session, now, tick]);

  const byId = useMemo(() => new Map((dishes ?? []).map((d) => [d.id, d])), [dishes]);
  const groups = useMemo(() => {
    const seen = new Map<string, string>();
    for (const dish of dishes ?? []) if (!seen.has(dish.menuGroupId)) seen.set(dish.menuGroupId, dish.groupName);
    return [...seen].map(([id, name]) => ({ id, name }));
  }, [dishes]);

  const visible = useMemo(() => {
    const q = plain(query.trim());
    return (dishes ?? []).filter(
      (dish) =>
        (group === 'all' || dish.menuGroupId === group) &&
        (!q || plain(dish.name).includes(q) || plain(dish.description ?? '').includes(q)),
    );
  }, [dishes, query, group]);

  const lines = Object.entries(cart).filter(([id, qty]) => qty > 0 && byId.has(id));
  const portions = lines.reduce((sum, [, qty]) => sum + qty, 0);
  const canOrder = session.canOrder;

  const change = useCallback(
    (dishId: string, delta: number) =>
      setCart((current) => {
        const qty = Math.min(MAX_PER_DISH, Math.max(0, (current[dishId] ?? 0) + delta));
        const next = { ...current };
        if (qty) next[dishId] = qty;
        else delete next[dishId];
        return next;
      }),
    [setCart],
  );

  async function send() {
    setSending(true);
    setSendError('');
    orderKey.current ??= uuid();
    try {
      await api<OrderCreated>('POST', '/guest/current/orders', {
        csrf,
        idempotencyKey: orderKey.current,
        body: {
          items: lines.map(([dishId, quantity]) => ({
            dishId,
            quantity,
            contentVersion: byId.get(dishId)!.contentVersion,
            note: null,
          })),
          note: note.trim() || null,
        },
      });
      setCart(() => ({}));
      setNote('');
      setSheetOpen(false);
      notify('Đã gửi đơn! Nhân viên sẽ xác nhận món.', {
        href: `/ban/${encodeURIComponent(tableCode)}/don`,
        linkText: 'Xem đơn',
      });
    } catch (error) {
      setSendError(errorText(error));
      if (isApiError(error, 401) || (isApiError(error) && error.code.startsWith('CSRF'))) void refresh();
      if (isApiError(error, 409)) void loadMenu(); // món hết / nội dung món đổi
    } finally {
      setSending(false);
    }
  }

  const lockText = canOrder
    ? ''
    : left <= 0
      ? 'Đã hết giờ gọi món. Bạn vẫn xem được đơn đã gọi và hóa đơn.'
      : session.requestedPayment
        ? 'Bàn đã yêu cầu thanh toán nên tạm dừng gọi món.'
        : 'Tạm dừng gọi món. Hỏi nhân viên nếu cần hỗ trợ.';

  return (
    <div className={styles.page}>
      <section className={`${styles.hello} fade-up d1`}>
        <div>
          <strong>Xin chào, {session.device.guestName}</strong>
          <span className={styles.sub}>
            {session.table.label} · Gói {session.visit.currentPackageMinutes} phút · Hạn gọi món{' '}
            {clock(session.visit.orderDeadline)}
          </span>
        </div>
        <span className={`${styles.timer} ${left <= 10 ? styles.timerLow : ''} num`}>
          <IconClock />
          {left > 0 ? `Còn ${left} phút` : 'Hết giờ gọi'}
        </span>
      </section>

      <h1 className={`${styles.title} fade-up d2`}>Hôm nay bạn muốn ăn gì?</h1>

      {lockText ? (
        <p className={styles.lock} role="status">
          {lockText}
        </p>
      ) : null}

      <div className={`${styles.search} fade-up d3`}>
        <IconSearch />
        <label htmlFor="tim" className="sr-only">
          Tìm món
        </label>
        <input
          id="tim"
          type="search"
          placeholder="Tìm món bạn yêu thích…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          enterKeyHint="search"
        />
      </div>

      <div className={`${styles.chips} fade-up d4`} role="group" aria-label="Nhóm món">
        {[{ id: 'all', name: 'Tất cả' }, ...groups].map((g) => (
          <button
            key={g.id}
            type="button"
            className={styles.chip}
            aria-pressed={group === g.id}
            onClick={() => setGroup(g.id)}
          >
            {g.name}
          </button>
        ))}
      </div>

      {loadError && !dishes ? (
        <div className={styles.empty}>
          <p>{loadError}</p>
          <button type="button" className="btn btn-ghost" onClick={() => void loadMenu()}>
            Tải lại thực đơn
          </button>
        </div>
      ) : !dishes ? (
        <div className={styles.grid} aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className={`${styles.card} ${styles.skeleton}`} />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className={styles.empty}>
          <p>Không có món nào khớp “{query}”.</p>
        </div>
      ) : (
        <div className={styles.grid}>
          {visible.map((dish, index) => (
            <DishCard
              key={dish.id}
              dish={dish}
              qty={cart[dish.id] ?? 0}
              canOrder={canOrder}
              onChange={change}
              delay={index < 8 ? index : 0}
            />
          ))}
        </div>
      )}

      {canOrder && (
        <div className={styles.cartBar}>
          <div className={styles.cartText}>
            <strong className="num">
              {lines.length ? `${lines.length} món · ${portions} phần` : 'Chưa chọn món nào'}
            </strong>
            <span>Chỉnh số phần ngay trên thực đơn</span>
          </div>
          <button type="button" className="btn" disabled={!lines.length} onClick={() => setSheetOpen(true)}>
            Gọi món
            {portions ? (
              <span key={portions} className={`${styles.count} num`}>
                {portions}
              </span>
            ) : null}
          </button>
        </div>
      )}

      {sheetOpen && (
        <CartSheet
          lines={lines.map(([id, qty]) => ({ dish: byId.get(id)!, qty }))}
          note={note}
          onNote={setNote}
          onChange={change}
          onClose={() => !sending && setSheetOpen(false)}
          onSend={send}
          sending={sending}
          error={sendError}
        />
      )}
    </div>
  );
}

const DishCard = memo(function DishCard({
  dish,
  qty,
  canOrder,
  onChange,
  delay,
}: {
  dish: Dish;
  qty: number;
  canOrder: boolean;
  onChange: (dishId: string, delta: number) => void;
  delay: number;
}) {
  const description = guestDescription(dish.description);
  const orderable = canOrder && dish.available;
  return (
    <article
      className={`${styles.card} ${dish.imageUrl ? '' : styles.noImage} ${dish.available ? '' : styles.soldOut} fade-up`}
      style={{ animationDelay: `${delay * 0.04}s` }}
    >
      {dish.imageUrl ? (
        // Ảnh do backend thu nhỏ sẵn và cache 1 năm (link có ?v=), không cần next/image.
        <img className={styles.image} src={dish.imageUrl} alt="" width={88} height={88} loading="lazy" decoding="async" />
      ) : null}
      <div className={styles.info}>
        <h2 className={styles.name}>{dish.name}</h2>
        {description ? <p className={styles.desc}>{description}</p> : null}
        <span className={styles.spec}>{dish.portionSpec}</span>
        <div className={styles.row}>
          <span className={dish.available ? styles.badgeOk : styles.badgeOut}>
            {dish.available ? 'Còn món' : 'Tạm hết'}
          </span>
          {orderable ? (
            qty === 0 ? (
              <button type="button" className={styles.add} onClick={() => onChange(dish.id, 1)} aria-label={`Thêm ${dish.name}`}>
                <IconPlus /> Thêm
              </button>
            ) : (
              <Stepper name={dish.name} qty={qty} onMinus={() => onChange(dish.id, -1)} onPlus={() => onChange(dish.id, 1)} />
            )
          ) : null}
        </div>
      </div>
    </article>
  );
});

function Stepper({ name, qty, onMinus, onPlus }: { name: string; qty: number; onMinus: () => void; onPlus: () => void }) {
  return (
    <div className={styles.stepper}>
      <button type="button" className={styles.qbtn} onClick={onMinus} aria-label={`Bớt 1 phần ${name}`}>
        <IconMinus />
      </button>
      <span key={qty} className={`${styles.qty} num`} aria-live="polite" aria-label={`${qty} phần`}>
        {qty}
      </span>
      <button type="button" className={styles.qbtn} onClick={onPlus} disabled={qty >= MAX_PER_DISH} aria-label={`Thêm 1 phần ${name}`}>
        <IconPlus />
      </button>
    </div>
  );
}

function CartSheet({
  lines,
  note,
  onNote,
  onChange,
  onClose,
  onSend,
  sending,
  error,
}: {
  lines: { dish: Dish; qty: number }[];
  note: string;
  onNote: (value: string) => void;
  onChange: (dishId: string, delta: number) => void;
  onClose: () => void;
  onSend: () => void;
  sending: boolean;
  error: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  const portions = lines.reduce((sum, line) => sum + line.qty, 0);
  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        ref={panel}
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gio-tieu-de"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.sheetHead}>
          <h2 id="gio-tieu-de">Món bạn chọn</h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Đóng">
            <IconClose />
          </button>
        </div>
        {lines.length === 0 ? (
          <p className={styles.sheetEmpty}>Giỏ đang trống. Chọn món ở thực đơn nhé.</p>
        ) : (
          <ul className={styles.lines}>
            {lines.map(({ dish, qty }) => (
              <li key={dish.id}>
                <div className={styles.lineInfo}>
                  <strong>{dish.name}</strong>
                  <span>{dish.portionSpec}</span>
                </div>
                <Stepper name={dish.name} qty={qty} onMinus={() => onChange(dish.id, -1)} onPlus={() => onChange(dish.id, 1)} />
              </li>
            ))}
          </ul>
        )}
        <label className={styles.noteLabel} htmlFor="ghi-chu">
          Ghi chú cho bếp <span>(không bắt buộc)</span>
        </label>
        <textarea
          id="ghi-chu"
          className={styles.note}
          rows={2}
          maxLength={500}
          placeholder="Ví dụ: ít wasabi, mang nước tương thêm"
          value={note}
          onChange={(e) => onNote(e.target.value)}
        />
        {error ? (
          <p className={styles.sendError} role="alert">
            {error}
          </p>
        ) : null}
        <p className={styles.sheetHint}>Gửi xong nhân viên sẽ xác nhận. Đơn chưa xác nhận vẫn hủy được ở mục Đơn đã gọi.</p>
        <button type="button" className="btn btn-block" disabled={!lines.length || sending} onClick={onSend}>
          {sending ? (
            <span className="dots" aria-label="Đang gửi">
              <span />
              <span />
              <span />
            </span>
          ) : (
            <>Gửi đơn · {portions} phần</>
          )}
        </button>
      </div>
    </div>
  );
}

const svg = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};
const IconPlus = () => (
  <svg {...svg} width={16} height={16}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
const IconMinus = () => (
  <svg {...svg} width={16} height={16}>
    <path d="M5 12h14" />
  </svg>
);
const IconClock = () => (
  <svg {...svg} width={15} height={15}>
    <path d="M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0" />
  </svg>
);
const IconSearch = () => (
  <svg {...svg} width={18} height={18} className={styles.searchIcon}>
    <path d="M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0" />
  </svg>
);
const IconClose = () => (
  <svg {...svg} width={20} height={20}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
