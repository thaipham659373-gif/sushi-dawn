'use client';

import { useCommand } from '@/controllers/staff/use-command';
import * as OrderModel from '@/models/order.model';
import type { Delivery, StaffOrderDetail, StaffOrderItem } from '@/models/types/staff';
import { remainingOf } from '@/models/types/staff';
import { useState } from 'react';

export type ExcludeForm = {
  quantity: number;
  reason: string;
  kind: 'unavailable' | 'customer_cancel_unprepared';
  kitchenChecked: boolean;
  markDishUnavailable: boolean;
  showErrors: boolean;
};

export type CorrectForm = { quantity: number; reason: string; showErrors: boolean };

/** Controller của ServePanel: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useServePanel({
  detail,
  onDone,
}: {
  detail: StaffOrderDetail;
  onDone: () => void | Promise<void>;
}) {
  const { order, items, deliveries, exclusions } = detail;
  const { run, busy, notify } = useCommand();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [excludeFor, setExcludeFor] = useState<string | null>(null);
  const [exclude, setExclude] = useState<ExcludeForm | null>(null);
  const [correctFor, setCorrectFor] = useState<string | null>(null);
  const [correct, setCorrect] = useState<CorrectForm | null>(null);
  const itemOf = (id: string) => items.find((i) => i.id === id);
  const remainingTotal = items.reduce((n, i) => n + remainingOf(i), 0);
  const deliver = async (item: StaffOrderItem, quantity: number) => {
    const ok = await run(
      'deliver:' + item.id,
      OrderModel.deliverItem(item.id, {
        quantity,
      }),
    );
    if (!ok) return false;
    setQty((s) => ({ ...s, [item.id]: 0 }));
    return true;
  };
  const deliverOne = async (item: StaffOrderItem) => {
    const quantity = Math.min(qty[item.id] || remainingOf(item), remainingOf(item));
    if (await deliver(item, quantity)) {
      notify(`Đã ghi giao ${quantity} phần ${item.dishNameSnapshot}.`);
      await onDone();
    }
  };
  const deliverAll = async () => {
    let count = 0;
    for (const item of items) {
      const rest = remainingOf(item);
      if (rest > 0 && (await deliver(item, rest))) count += rest;
    }
    if (count) notify(`Đã ghi giao ${count} phần · Đơn đã giao đủ.`);
    await onDone();
  };
  const openExclude = (item: StaffOrderItem) => {
    setCorrectFor(null);
    setExcludeFor(item.id);
    setExclude({
      quantity: remainingOf(item),
      reason: '',
      kind: 'unavailable',
      kitchenChecked: false,
      markDishUnavailable: false,
      showErrors: false,
    });
  };
  const saveExclude = async (item: StaffOrderItem) => {
    if (!exclude) return;
    if (!exclude.reason.trim() || !exclude.kitchenChecked)
      return setExclude({ ...exclude, showErrors: true });
    const ok = await run(
      'exclude',
      OrderModel.excludeItem(item.id, {
        quantity: exclude.quantity,
        reason: exclude.reason.trim(),
        kind: exclude.kind,
        kitchenChecked: true,
        ...(exclude.kind === 'customer_cancel_unprepared'
          ? { unpreparedQuantityConfirmed: exclude.quantity }
          : {}),
        ...(exclude.markDishUnavailable ? { markDishUnavailable: true } : {}),
      }),
    );
    if (!ok) return;
    notify(`Đã loại ${exclude.quantity} phần ${item.dishNameSnapshot} chưa giao.`);
    setExcludeFor(null);
    setExclude(null);
    await onDone();
  };
  const openCorrect = (delivery: Delivery) => {
    setExcludeFor(null);
    setCorrectFor(delivery.id);
    setCorrect({ quantity: delivery.effectiveQuantity, reason: '', showErrors: false });
  };
  const saveCorrect = async (delivery: Delivery) => {
    if (!correct) return;
    if (!correct.reason.trim()) return setCorrect({ ...correct, showErrors: true });
    if (correct.quantity === delivery.effectiveQuantity) return notify('Số phần chưa thay đổi.', 'error');
    const ok = await run(
      'correct',
      OrderModel.correctDelivery(delivery.id, {
        expectedQuantityBefore: delivery.effectiveQuantity,
        correctedQuantity: correct.quantity,
        reason: correct.reason.trim(),
      }),
    );
    if (!ok) return;
    notify(`Đã sửa lượng giao: ${delivery.effectiveQuantity} → ${correct.quantity} phần.`);
    setCorrectFor(null);
    setCorrect(null);
    await onDone();
  };
  const sortedDeliveries = [...deliveries].sort((a, b) => Date.parse(b.servedAt) - Date.parse(a.servedAt));
  return {
    order,
    items,
    deliveries,
    exclusions,
    busy,
    qty,
    setQty,
    excludeFor,
    setExcludeFor,
    exclude,
    setExclude,
    correctFor,
    setCorrectFor,
    correct,
    setCorrect,
    itemOf,
    remainingTotal,
    deliverOne,
    deliverAll,
    openExclude,
    saveExclude,
    openCorrect,
    saveCorrect,
    sortedDeliveries,
  };
}
