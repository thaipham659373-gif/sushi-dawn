'use client';

import { useGuest } from '@/controllers/guest/GuestProvider';
import { errorText, isApiError } from '@/models/api';
import { keys, readLocal, writeLocal } from '@/models/local';
import * as MenuModel from '@/models/menu.model';
import * as OrderModel from '@/models/order.model';
import type { Dish } from '@/models/types/guest';
import { uuid } from '@/models/uuid';
import { minutesLeft } from '@/views/shared/format';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type Cart = Record<string, number>;

export const MAX_PER_DISH = 99;

export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();

/** Controller của MenuScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useMenu() {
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
      const { items } = await MenuModel.guestMenu();
      setDishes(items.filter((dish) => dish.active));
      setLoadError('');
    } catch (error) {
      if (isApiError(error, 401)) return void refresh();
      setLoadError(errorText(error));
    }
  }, [refresh]);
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
  useEffect(() => {
    if (!dishes) return;
    const ok = new Set(dishes.filter((d) => d.available).map((d) => d.id));
    const removed = Object.keys(cart).filter((id) => !ok.has(id));
    if (removed.length) {
      setCart((current) => Object.fromEntries(Object.entries(current).filter(([id]) => ok.has(id))));
      notify(`${removed.length} món trong giỏ vừa hết, đã bỏ ra khỏi giỏ.`, { tone: 'error' });
    }
  }, [dishes]); // chỉ chạy khi thực đơn vừa tải lại
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const left = useMemo(() => minutesLeft(session.visit.orderDeadline, now()), [session, now, tick]);
  const byId = useMemo(() => new Map((dishes ?? []).map((d) => [d.id, d])), [dishes]);
  const groups = useMemo(() => {
    const seen = new Map<string, string>();
    for (const dish of dishes ?? [])
      if (!seen.has(dish.menuGroupId)) seen.set(dish.menuGroupId, dish.groupName);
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
  // Hết hạn gọi món thì khóa nút ngay trên máy, không chờ máy chủ báo lại.
  const canOrder = session.canOrder && left > 0;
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
      await OrderModel.sendOrder({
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
  return {
    session,
    dishes,
    loadError,
    query,
    setQuery,
    group,
    setGroup,
    cart,
    sheetOpen,
    setSheetOpen,
    note,
    sending,
    sendError,
    setNote,
    loadMenu,
    left,
    byId,
    groups,
    visible,
    lines,
    portions,
    canOrder,
    change,
    send,
    lockText,
  };
}

/** Controller của CartSheet: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useCartSheet({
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
  // Giữ onClose mới nhất trong ref: màn cha tạo hàm mới mỗi lần vẽ lại, nếu đưa vào dependency thì
  // effect chạy lại sau mỗi phím gõ ở ô ghi chú và kéo focus về khung (lỗi chỉ gõ được 1 chữ).
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    panel.current?.focus(); // chỉ một lần, lúc mở giỏ
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, []);
  const portions = lines.reduce((sum, line) => sum + line.qty, 0);
  return { panel, portions };
}
