'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { useCommand } from '@/controllers/staff/use-command';
import { errorText } from '@/models/api';
import type { Ticket, TimeQuote, VisitDetail } from '@/models/types/staff';
import * as VisitModel from '@/models/visit.model';
import { clock } from '@/views/shared/format';
import { useCallback, useEffect, useMemo, useState } from 'react';

export type Mode = 'none' | 'add' | 'depart' | 'fix' | 'upgrade' | 'extend';

/** Controller của GuestTimeScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useGuestTime({ code }: { code: string }) {
  const { tables, tablesLoaded, version, now } = useStaff();
  const table = tables.find((t) => t.code === code);
  const visitId = table?.visitId ?? null;
  const [detail, setDetail] = useState<VisitDetail | null>(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<Mode>('none');
  const load = useCallback(async () => {
    if (!visitId) return;
    try {
      setDetail(await VisitModel.visitDetail(visitId));
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [visitId]);
  useEffect(() => {
    setDetail(null);
  }, [visitId]);
  useEffect(() => {
    void load();
  }, [load, version]);
  return { tablesLoaded, now, table, visitId, detail, error, mode, setMode, load };
}

/** Controller của AddGuests: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useAddGuests({
  detail,
  onDone,
  onClose,
}: {
  detail: VisitDetail;
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const { run, busy, notify } = useCommand();
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const minutes = detail.visit.currentPackageMinutes;
  const rate = (age: 'adult' | 'child') =>
    Number(
      detail.visit.policySnapshot?.rates.find(
        (r) => r.rateKind === 'package' && r.ageCategory === age && r.durationMinutes === minutes,
      )?.amountVnd ?? 0,
    );
  const total = adults * rate('adult') + children * rate('child');
  const save = async () => {
    const ok = await run(
      'add',
      VisitModel.addGuests(detail.visit.id, {
        adultCount: adults,
        childCount: children,
      }),
    );
    if (!ok) return;
    notify(`Đã thêm ${adults + children} khách.`);
    await onDone();
  };
  return { busy, adults, setAdults, children, setChildren, minutes, rate, total, save };
}

/** Controller của Depart: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useDepart({
  staying,
  visitId,
  onDone,
  onClose,
}: {
  staying: Ticket[];
  visitId: string;
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const { run, busy, notify } = useCommand();
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const save = async () => {
    const ok = await run('depart', VisitModel.recordDepartures(visitId, { ticketIds: picked }));
    if (!ok) return;
    notify(`Đã ghi ${picked.length} khách rời bàn.`);
    await onDone();
  };
  return { busy, picked, toggle, save };
}

/** Controller của Fix: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useFix({
  tickets,
  visitId,
  onDone,
  onClose,
}: {
  tickets: Ticket[];
  visitId: string;
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const { run, busy, notify } = useCommand();
  const [ticketId, setTicketId] = useState(tickets[0]?.id ?? '');
  const [what, setWhat] = useState<'age' | 'undepart'>('age');
  const [reason, setReason] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const ticket = tickets.find((t) => t.id === ticketId);
  const save = async () => {
    if (!ticket) return;
    if (!reason.trim()) return setShowErrors(true);
    const correction =
      what === 'age'
        ? {
            ticketId: ticket.id,
            fieldName: 'age_category',
            expectedBefore: ticket.ageCategory,
            correctedValue: ticket.ageCategory === 'adult' ? 'child' : 'adult',
          }
        : {
            ticketId: ticket.id,
            fieldName: 'departed_at',
            expectedBefore: ticket.departedAt,
            correctedValue: null,
          };
    const ok = await run(
      'fix',
      VisitModel.correctGuests(visitId, {
        corrections: [correction],
        reason: reason.trim(),
      }),
    );
    if (!ok) return;
    notify(
      what === 'age'
        ? `Đã sửa vé ${ticket.ticketNo} thành ${ticket.ageCategory === 'adult' ? 'trẻ em' : 'người lớn'}.`
        : `Đã bỏ ghi rời của vé ${ticket.ticketNo}.`,
    );
    await onDone();
  };
  return {
    busy,
    ticketId,
    setTicketId,
    what,
    setWhat,
    reason,
    setReason,
    showErrors,
    ticket,
    save,
  };
}

/** Controller của TimeChangeForm: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useTimeChangeForm({
  kind,
  detail,
  staying,
  expired,
  onDone,
  onClose,
}: {
  kind: 'upgrade' | 'extension';
  detail: VisitDetail;
  staying: Ticket[];
  expired: boolean;
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const { run, busy, notify } = useCommand();
  const { csrf } = useStaff();
  const [minutes, setMinutes] = useState<30 | 60>(30);
  const [picked, setPicked] = useState<string[]>(() => staying.map((t) => t.id));
  const [quote, setQuote] = useState<TimeQuote | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const visitId = detail.visit.id;
  const deadline = Date.parse(detail.visit.orderDeadline);
  const body = useMemo(
    () =>
      kind === 'upgrade'
        ? { continuingTicketIds: picked }
        : { extensionMinutes: minutes, continuingTicketIds: picked },
    [kind, minutes, picked],
  );
  useEffect(() => {
    if (!picked.length) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    VisitModel.quoteTimeChange(visitId, { body: { kind, ...body }, csrf })
      .then((q) => {
        if (!cancelled) {
          setQuote(q);
          setQuoteError('');
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setQuote(null);
          setQuoteError(errorText(e));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [visitId, kind, body, picked.length, csrf]);
  const newDeadline =
    kind === 'upgrade'
      ? new Date(deadline + 30 * 60_000)
      : new Date(Math.max(deadline, Date.now()) + minutes * 60_000);
  const ticketOf = (id: string) => staying.find((t) => t.id === id);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const save = async () => {
    const path = kind === 'upgrade' ? 'upgrades' : 'extensions';
    const ok = await run(path, VisitModel.changeTime(visitId, path, body));
    if (!ok) return;
    notify(
      kind === 'upgrade'
        ? `Đã nâng lên gói 90 phút · hạn mới ${clock(newDeadline.toISOString())}.`
        : `Đã gia hạn ${minutes} phút.`,
    );
    await onDone();
  };
  return {
    busy,
    minutes,
    setMinutes,
    picked,
    quote,
    quoteError,
    deadline,
    newDeadline,
    ticketOf,
    toggle,
    save,
  };
}
