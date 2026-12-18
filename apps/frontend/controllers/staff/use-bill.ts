'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { useCommand } from '@/controllers/staff/use-command';
import { errorText } from '@/models/api';
import * as BillModel from '@/models/bill.model';
import type { PayResult, StaffInvoice, StaffPayment, StaffTable } from '@/models/types/staff';
import * as VisitModel from '@/models/visit.model';
import { vnd } from '@/views/shared/format';
import { digits } from '@/views/staff/bill/bill-utils';
import { useCallback, useEffect, useState } from 'react';

export type Done = {
  code: string;
  total: string;
  change: number;
  closed: boolean;
  closeError?: string;
};

/** Controller của BillScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useBill({ code }: { code: string }) {
  const { tables, tablesLoaded, version } = useStaff();
  const table = tables.find((t) => t.code === code);
  const visitId = table?.visitId ?? null;
  const [invoice, setInvoice] = useState<StaffInvoice | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState<Done | null>(null);
  const load = useCallback(async () => {
    if (!visitId) return;
    try {
      setInvoice(await BillModel.staffInvoice(visitId));
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [visitId]);
  useEffect(() => {
    setInvoice(null);
  }, [visitId]);
  useEffect(() => {
    void load();
  }, [load, version]);
  useEffect(() => {
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);
  return { tablesLoaded, table, visitId, invoice, error, done, setDone, load };
}

/** Controller của CheckoutPanel: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useCheckoutPanel({ table, reload }: { table: StaffTable; reload: () => Promise<void> }) {
  const { run, busy, notify } = useCommand();
  const [confirm, setConfirm] = useState(false);
  const base = `/nhan-vien/ban/${encodeURIComponent(table.code)}`;
  const blockers = [
    table.pendingOrders
      ? { text: `${table.pendingOrders} đơn chờ duyệt`, href: `/nhan-vien/don?ban=${table.code}` }
      : null,
    table.remainingPortions
      ? { text: `${table.remainingPortions} phần đã duyệt chưa giao`, href: '/nhan-vien/giao-mon' }
      : null,
  ].filter(Boolean) as { text: string; href: string }[];
  const checkout = async () => {
    const ok = await run('checkout', BillModel.checkout(table.visitId as string, {}));
    if (!ok) return;
    notify(`Đã chốt bill ${table.code}. Bàn ngừng gọi món mới.`);
    setConfirm(false);
    await reload();
  };
  return { busy, confirm, setConfirm, base, blockers, checkout };
}

/** Controller của CollectPanel: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useCollectPanel({
  invoice,
  remaining,
  reload,
  onPaid,
}: {
  invoice: StaffInvoice;
  remaining: number;
  reload: () => Promise<void>;
  onPaid: (done: Done) => void;
}) {
  const { run, busy, notify } = useCommand();
  // Khung thu tiền chỉ hiện khi bill đã chốt, lúc đó bill luôn có mã.
  const invoiceId = invoice.id as string;
  const [method, setMethod] = useState<'cash' | 'bank_transfer'>('cash');
  const [amount, setAmount] = useState(String(remaining));
  const [reference, setReference] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [verified, setVerified] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [cancel, setCancel] = useState<string | null>(null);
  const value = digits(amount);
  const change = method === 'cash' ? Math.max(0, value - remaining) : 0;
  const overage = method === 'bank_transfer' ? Math.max(0, value - remaining) : 0;
  const bankOk = !!invoice.bankTransferAvailable;
  const revision = invoice.checkoutRevision ?? 1;
  useEffect(() => setAmount(String(remaining)), [remaining]);
  const quick = [
    ...new Set([
      remaining,
      Math.ceil(remaining / 50_000) * 50_000,
      Math.ceil(remaining / 100_000) * 100_000,
      Math.ceil(remaining / 500_000) * 500_000,
    ]),
  ].filter((n) => n > 0);
  const after = async (result: PayResult | undefined) => {
    if (!result) return;
    if (result.paidInFull) {
      onPaid({
        code: invoice.invoiceCode ?? '',
        total: invoice.totalDueVnd ?? '0',
        change,
        closed: !!result.visitClosed,
        closeError: result.visitCloseError,
      });
      notify(change ? `Đã thu đủ. Trả khách ${vnd(change)} tiền thừa.` : 'Đã thu đủ tiền.');
    } else notify(`Đã ghi nhận ${vnd(value)}. Còn thiếu ${vnd(result.remainingVnd ?? 0)}.`);
    setReference('');
    setFiles([]);
    setVerified(false);
    setShowErrors(false);
    await reload();
  };
  const pay = async () => {
    if (value <= 0) return setShowErrors(true);
    const actualReceivedAt = new Date().toISOString();
    if (method === 'cash') {
      const result = await run<PayResult>(
        'pay',
        BillModel.recordPayment(invoiceId, {
          expectedCheckoutRevision: revision,
          method: 'cash',
          receivedAmountVnd: String(value),
          actualReceivedAt,
        }),
      );
      return after(result);
    }
    if (!reference.trim() || !files.length || !verified) return setShowErrors(true);
    const metadata = {
      expectedCheckoutRevision: revision,
      method: 'bank_transfer',
      receivedAmountVnd: String(value),
      actualReceivedAt,
      bankTransactionReference: reference.trim(),
      bankFundsVerified: true,
    };
    const form = new FormData();
    form.append('metadata', JSON.stringify(metadata));
    for (const file of files) form.append('proofImages', file);
    const signature = JSON.stringify({
      ...metadata,
      actualReceivedAt: '',
      files: files.map((f) => f.name + f.size),
    });
    const result = await run<PayResult>('pay', BillModel.recordPayment(invoiceId, form), signature);
    return after(result);
  };
  const confirmFull = async () => {
    const result = await run<PayResult>(
      'confirm',
      BillModel.confirmPayment(invoiceId, {
        expectedCheckoutRevision: revision,
      }),
    );
    if (result) await after({ ...result, paidInFull: true });
  };
  const cancelCheckout = async () => {
    if (!cancel?.trim()) return setShowErrors(true);
    const ok = await run(
      'cancel',
      BillModel.cancelCheckout(invoiceId, {
        expectedCheckoutRevision: revision,
        reason: cancel.trim(),
      }),
    );
    if (!ok) return;
    notify('Đã hủy chốt bill. Bàn gọi món lại được nếu còn giờ.');
    setCancel(null);
    await reload();
  };
  return {
    busy,
    method,
    setMethod,
    setAmount,
    reference,
    setReference,
    files,
    setFiles,
    verified,
    setVerified,
    showErrors,
    cancel,
    setCancel,
    value,
    change,
    overage,
    bankOk,
    quick,
    pay,
    confirmFull,
    cancelCheckout,
  };
}

/** Controller của PaidPanel: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function usePaidPanel({
  table,
  invoice,
  reload,
}: {
  table: StaffTable;
  invoice: StaffInvoice;
  reload: () => Promise<void>;
}) {
  const { run, busy, notify } = useCommand();
  const [confirm, setConfirm] = useState(false);
  const close = async () => {
    const ok = await run('close', VisitModel.closeVisit(table.visitId as string, { guestsHaveLeft: true }));
    if (!ok) return;
    notify(`Đã đóng lượt ${table.code}. Bàn trống, máy khách đã khóa.`);
    await reload();
  };
  return { busy, confirm, setConfirm, close };
}

/** Controller của PaymentsBox: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function usePaymentsBox({ invoice, reload }: { invoice: StaffInvoice; reload: () => Promise<void> }) {
  const { run, busy, notify } = useCommand();
  const [open, setOpen] = useState<{ id: string; mode: 'fix' | 'refund' } | null>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [kind, setKind] = useState<'overpayment' | 'sale_reduction'>('sale_reduction');
  const [reference, setReference] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [showErrors, setShowErrors] = useState(false);
  const start = (p: StaffPayment, mode: 'fix' | 'refund') => {
    setOpen({ id: p.id, mode });
    setAmount(mode === 'fix' ? p.receivedAmountVnd : '');
    setReason('');
    setKind(p.method === 'bank_transfer' ? 'overpayment' : 'sale_reduction');
    setReference('');
    setFiles([]);
    setShowErrors(false);
  };
  const save = async (p: StaffPayment) => {
    const value = digits(amount);
    if (!reason.trim() || (open?.mode === 'refund' && value <= 0)) return setShowErrors(true);
    if (open?.mode === 'fix') {
      const ok = await run(
        'fix',
        BillModel.correctPayment(p.id, {
          expectedCorrectionNo: p.correctionNo,
          receivedAmountAfterVnd: String(value),
          reason: reason.trim(),
        }),
      );
      if (!ok) return;
      notify('Đã sửa khoản thu. Khoản gốc và lịch sử sửa vẫn được giữ.');
    } else {
      const meta = {
        kind,
        amountVnd: String(value),
        method: p.method,
        actualRefundedAt: new Date().toISOString(),
        reason: reason.trim(),
        ...(reference.trim() ? { bankTransactionReference: reference.trim() } : {}),
      };
      let ok;
      if (p.method === 'bank_transfer') {
        if (!reference.trim() || !files.length) return setShowErrors(true);
        const form = new FormData();
        form.append('metadata', JSON.stringify(meta));
        for (const f of files) form.append('proofImages', f);
        ok = await run(
          'refund',
          BillModel.refund(p.id, form),
          JSON.stringify({ ...meta, actualRefundedAt: '', f: files.map((f) => f.name) }),
        );
      } else ok = await run('refund', BillModel.refund(p.id, meta));
      if (!ok) return;
      notify(`Đã ghi hoàn ${vnd(value)}.`);
    }
    setOpen(null);
    await reload();
  };
  return {
    busy,
    open,
    setOpen,
    amount,
    setAmount,
    reason,
    setReason,
    kind,
    setKind,
    reference,
    setReference,
    files,
    setFiles,
    showErrors,
    start,
    save,
  };
}
