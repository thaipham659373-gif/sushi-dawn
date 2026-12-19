'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { useCommand } from '@/controllers/staff/use-command';
import { errorText } from '@/models/api';
import * as BillModel from '@/models/bill.model';
import * as PrintModel from '@/models/print.model';
import type { StaffInvoice, Validation, VisitDetail } from '@/models/types/staff';
import * as VisitModel from '@/models/visit.model';
import { digits } from '@/views/staff/bill/bill-utils';
import { useEffect, useState } from 'react';

export type Kind =
  | 'open_visit'
  | 'add_guests'
  | 'time_change'
  | 'checkout'
  | 'record_payment'
  | 'close_visit';

export const KINDS: { value: Kind; label: string }[] = [
  { value: 'open_visit', label: 'Mở lượt' },
  { value: 'add_guests', label: 'Thêm khách' },
  { value: 'time_change', label: 'Nâng gói / gia hạn' },
  { value: 'checkout', label: 'Chốt bill' },
  { value: 'record_payment', label: 'Thu tiền mặt' },
  { value: 'close_visit', label: 'Đóng lượt' },
];
export type Saved = { ref: string; kind: string; at: string };

/** "2026-11-24T19:05" theo giờ máy → ISO có múi giờ. */
export const localNow = () => {
  const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
};

/** Controller của PaperScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function usePaper() {
  const { tables, csrf } = useStaff();
  const { run, busy, notify } = useCommand();
  const [ref, setRef] = useState('');
  const [kind, setKind] = useState<Kind>('open_visit');
  const [at, setAt] = useState(localNow);
  const [reason, setReason] = useState('Mất mạng, ghi trên giấy');
  const [tableCode, setTableCode] = useState('');
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [pkg, setPkg] = useState<60 | 90>(60);
  const [change, setChange] = useState<'upgrade' | 'extension'>('extension');
  const [minutes, setMinutes] = useState<30 | 60>(30);
  const [amount, setAmount] = useState('');
  const [visit, setVisit] = useState<VisitDetail | null>(null);
  const [invoice, setInvoice] = useState<StaffInvoice | null>(null);
  const [check, setCheck] = useState<Validation | null>(null);
  const [error, setError] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [saved, setSaved] = useState<Saved[]>([]);
  const empty = tables.filter((t) => t.state === 'empty');
  const open = tables.filter((t) => t.visitId);
  const table = tables.find((t) => t.code === tableCode);
  const choices = kind === 'open_visit' ? empty : open;
  useEffect(() => setCheck(null), [ref, kind, at, tableCode, adults, children, pkg, change, minutes, amount]);
  useEffect(() => setTableCode(''), [kind]);
  useEffect(() => {
    setVisit(null);
    setInvoice(null);
    if (!table?.visitId) return;
    if (kind === 'time_change')
      void VisitModel.visitDetail(table.visitId)
        .then(setVisit)
        .catch(() => null);
    if (kind === 'record_payment')
      void BillModel.staffInvoice(table.visitId)
        .then(setInvoice)
        .catch(() => null);
  }, [kind, table?.visitId]);
  const command = (): Record<string, unknown> | null => {
    if (!table) return null;
    switch (kind) {
      case 'open_visit':
        return { tableId: table.id, adultCount: adults, childCount: children, packageMinutes: pkg };
      case 'add_guests':
        return { visitId: table.visitId, adultCount: adults, childCount: children };
      case 'time_change': {
        const ids = (visit?.tickets ?? []).filter((t) => !t.departedAt && !t.invalidatedAt).map((t) => t.id);
        if (!ids.length) return null;
        return {
          visitId: table.visitId,
          kind: change,
          ...(change === 'extension' ? { extensionMinutes: minutes } : {}),
          continuingTicketIds: ids,
        };
      }
      case 'checkout':
        return { visitId: table.visitId };
      case 'record_payment':
        if (!invoice?.id || invoice.status !== 'checkout' || digits(amount) <= 0) return null;
        return {
          invoiceId: invoice.id,
          expectedCheckoutRevision: invoice.checkoutRevision,
          method: 'cash',
          receivedAmountVnd: String(digits(amount)),
        };
      case 'close_visit':
        return { visitId: table.visitId, guestsHaveLeft: true };
    }
  };
  const body = () => {
    const cmd = command();
    if (!ref.trim() || !reason.trim() || !cmd || !at) return null;
    return {
      offlineReference: ref.trim(),
      commandType: kind,
      command: cmd,
      actualOccurredAt: new Date(at).toISOString(),
      reason: reason.trim(),
    };
  };
  const validate = async () => {
    const b = body();
    if (!b) return setShowErrors(true);
    try {
      setCheck(await PrintModel.validatePaper({ body: b, csrf }));
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  };
  const commit = async () => {
    const b = body();
    if (!b) return setShowErrors(true);
    const ok = await run('commit', PrintModel.recordPaper(b));
    if (!ok) return;
    notify(`Đã ghi nhận phiếu ${b.offlineReference}.`);
    setSaved((list) => [
      {
        ref: b.offlineReference,
        kind: KINDS.find((k) => k.value === kind)!.label,
        at: b.actualOccurredAt,
      },
      ...list,
    ]);
    setRef('');
    setCheck(null);
    setShowErrors(false);
  };
  const missing = showErrors ? body() === null : false;
  return {
    busy,
    ref,
    setRef,
    kind,
    setKind,
    at,
    setAt,
    reason,
    setReason,
    tableCode,
    setTableCode,
    adults,
    setAdults,
    children,
    setChildren,
    pkg,
    setPkg,
    change,
    setChange,
    minutes,
    setMinutes,
    amount,
    setAmount,
    visit,
    invoice,
    check,
    error,
    showErrors,
    saved,
    table,
    choices,
    validate,
    commit,
    missing,
  };
}
