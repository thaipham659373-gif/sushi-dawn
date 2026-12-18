'use client';

import { useCommand } from '@/controllers/staff/use-command';
import * as OrderModel from '@/models/order.model';
import type { StaffOrderDetail } from '@/models/types/staff';
import { useState } from 'react';

export type Panel = 'none' | 'reject' | 'cancel';

/** Controller của ApproveForm: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useApproveForm({
  detail,
  onDone,
}: {
  detail: StaffOrderDetail;
  onDone: () => void | Promise<void>;
}) {
  const { order, items } = detail;
  const { run, busy, notify } = useCommand();
  const [approved, setApproved] = useState<Record<string, number>>(() =>
    Object.fromEntries(items.map((i) => [i.id, i.requestedQuantity])),
  );
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [soldOut, setSoldOut] = useState<Record<string, boolean>>({});
  const [showErrors, setShowErrors] = useState(false);
  const [panel, setPanel] = useState<Panel>('none');
  const [panelReason, setPanelReason] = useState('');
  const [panelError, setPanelError] = useState(false);
  const excludedOf = (id: string, requested: number) => requested - (approved[id] ?? requested);
  const totalApproved = items.reduce((n, i) => n + (approved[i.id] ?? i.requestedQuantity), 0);
  const totalExcluded = items.reduce((n, i) => n + excludedOf(i.id, i.requestedQuantity), 0);
  const missingReason = items.some(
    (i) => excludedOf(i.id, i.requestedQuantity) > 0 && !reasons[i.id]?.trim(),
  );
  const decide = async (allZeroReason?: string) => {
    const body = {
      items: items.map((i) => {
        const a = allZeroReason ? 0 : (approved[i.id] ?? i.requestedQuantity);
        const excluded = i.requestedQuantity - a;
        return {
          orderItemId: i.id,
          approvedQuantity: a,
          excludedQuantity: excluded,
          ...(excluded > 0 ? { exclusionReason: (allZeroReason ?? reasons[i.id] ?? '').trim() } : {}),
        };
      }),
      soldOutDishIds: allZeroReason
        ? []
        : [
            ...new Set(
              items
                .filter((i) => soldOut[i.id] && excludedOf(i.id, i.requestedQuantity) > 0)
                .map((i) => i.dishId),
            ),
          ],
    };
    const result = await run<{ status: string }>('decide', OrderModel.decideOrder(order.id, body));
    if (!result) return;
    const total = body.items.reduce((n, i) => n + i.approvedQuantity, 0);
    notify(total ? `Đã duyệt ${total} phần · Đã tạo phiếu bếp.` : 'Đã từ chối toàn bộ đơn.');
    await onDone();
  };
  const approve = () => {
    if (missingReason) return setShowErrors(true);
    void decide();
  };
  const confirmPanel = async () => {
    const reason = panelReason.trim();
    if (!reason) return setPanelError(true);
    if (panel === 'reject') return decide(reason);
    const result = await run('cancel', OrderModel.cancelOrder(order.id, { reason }));
    if (!result) return;
    notify('Đã hủy đơn theo yêu cầu khách.');
    await onDone();
  };
  return {
    items,
    busy,
    approved,
    setApproved,
    reasons,
    setReasons,
    soldOut,
    setSoldOut,
    showErrors,
    panel,
    setPanel,
    panelReason,
    setPanelReason,
    panelError,
    setPanelError,
    excludedOf,
    totalApproved,
    totalExcluded,
    missingReason,
    approve,
    confirmPanel,
  };
}
