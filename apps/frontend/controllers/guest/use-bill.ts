'use client';

import { useGuest } from '@/controllers/guest/GuestProvider';
import { errorText, isApiError } from '@/models/api';
import * as BillModel from '@/models/bill.model';
import * as RequestModel from '@/models/request.model';
import type { Bill, PaymentRequest } from '@/models/types/guest';
import { uuid } from '@/models/uuid';
import { useCallback, useEffect, useRef, useState } from 'react';

/** Controller của BillScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useBill() {
  const { session, csrf, refresh, notify } = useGuest();
  const [bill, setBill] = useState<Bill | null>(null);
  const [request, setRequest] = useState<PaymentRequest>(null);
  const [loadError, setLoadError] = useState('');
  const [asking, setAsking] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const requestKey = useRef<string | null>(null);
  const load = useCallback(async () => {
    try {
      const [nextBill, nextRequest] = await Promise.all([
        BillModel.guestBill(),
        RequestModel.myPaymentRequest(),
      ]);
      setBill(nextBill);
      setRequest(nextRequest);
      setLoadError('');
    } catch (error) {
      if (isApiError(error, 401)) return void refresh();
      setLoadError(errorText(error));
    }
  }, [refresh]);
  useEffect(() => {
    void load();
  }, [load, session]);
  useEffect(() => {
    const timer = window.setInterval(load, 10_000);
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);
  async function sendRequest() {
    setSending(true);
    setSendError('');
    requestKey.current ??= uuid();
    try {
      await RequestModel.requestPayment({
        csrf,
        idempotencyKey: requestKey.current,
        body: {},
      });
      setAsking(false);
      notify('Đã báo nhân viên chốt bill.');
      await load();
    } catch (error) {
      setSendError(errorText(error));
      if (isApiError(error) && error.code.startsWith('CSRF')) void refresh();
    } finally {
      setSending(false);
    }
  }
  return {
    session,
    bill,
    request,
    loadError,
    asking,
    setAsking,
    sending,
    sendError,
    load,
    sendRequest,
  };
}

/** Controller của ConfirmSheet: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useConfirmSheet({
  total,
  sending,
  error,
  onSend,
  onClose,
}: {
  total: number;
  sending: boolean;
  error: string;
  onSend: () => void;
  onClose: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  // Như giỏ món: giữ onClose trong ref để chỉ đặt focus một lần lúc mở khung.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return { panel };
}
