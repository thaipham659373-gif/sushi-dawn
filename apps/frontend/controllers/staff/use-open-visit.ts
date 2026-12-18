'use client';

import { errorText } from '@/models/api';

import { useStaff } from '@/controllers/staff/StaffProvider';
import * as PolicyModel from '@/models/policy.model';
import * as TableModel from '@/models/table.model';
import type { PolicyRate } from '@/models/types/staff';
import { uuid } from '@/models/uuid';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

export type Promotion = {
  name?: string;
  startsAt?: string;
  endsAt?: string;
  minimumParticipants?: number | null;
  freeTicketCount?: number | null;
};

/** Controller của OpenVisitScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useOpenVisit({ code }: { code: string }) {
  const router = useRouter();
  const { tables, tablesLoaded, csrf, refreshTables, notify } = useStaff();
  const table = tables.find((t) => t.code === code);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [minutes, setMinutes] = useState<60 | 90>(60);
  const [rates, setRates] = useState<PolicyRate[] | null>(null);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [rateError, setRateError] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const attemptKey = useRef(uuid());
  const opened = useRef(false);
  useEffect(() => {
    PolicyModel.publicRestaurant()
      .then((data) => {
        setRates(data.packages);
        setPromotions((data.promotionTerms ?? []) as Promotion[]);
      })
      .catch(() => setRateError(true));
  }, []);
  useEffect(() => {
    attemptKey.current = uuid();
  }, [adults, children, minutes]);
  const submit = async (event: React.FormEvent, total: number) => {
    if (!table) return;
    event.preventDefault();
    if (sending) return;
    if (total < 1) return setError('Cần ít nhất 1 khách để mở lượt.');
    setSending(true);
    setError('');
    try {
      await TableModel.openVisit(table.id, {
        body: {
          adultCount: adults,
          childCount: children,
          packageMinutes: minutes,
        },
        csrf,
        idempotencyKey: attemptKey.current,
      });
      opened.current = true;
      await refreshTables();
      notify(`Đã mở lượt ${code} · ${total} khách · gói ${minutes} phút.`);
      router.replace(`/nhan-vien/ban/${encodeURIComponent(code)}`);
    } catch (e) {
      setError(errorText(e));
      setSending(false);
    }
  };

  return {
    submit,
    router,
    tablesLoaded,
    csrf,
    refreshTables,
    notify,
    table,
    adults,
    setAdults,
    children,
    setChildren,
    minutes,
    setMinutes,
    rates,
    promotions,
    rateError,
    sending,
    setSending,
    error,
    setError,
    attemptKey,
    opened,
  };
}
