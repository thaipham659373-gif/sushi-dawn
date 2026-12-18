'use client';

import { type TurnstileStatus } from '@/controllers/shared/use-turnstile';
import { errorText, isApiError } from '@/models/api';
import * as DeviceModel from '@/models/device.model';
import { keys, readLocal, writeLocal } from '@/models/local';
import * as TableModel from '@/models/table.model';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

export type Phase = 'checking' | 'form' | 'not-open' | 'invalid' | 'blocked' | 'error' | 'done';
export const PHONE = /^0[0-9]{9}$/;

export const cleanPhone = (value: string) => value.replace(/[\s.-]/g, '');

/** Controller của EntryScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useEntry({ tableCode, tableKey }: { tableCode: string; tableKey: string }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('checking');
  const [checkError, setCheckError] = useState('');
  const [label, setLabel] = useState('');
  const [key, setKey] = useState(tableKey);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [touched, setTouched] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [tsStatus, setTsStatus] = useState<TurnstileStatus>('loading');
  const [tsReset, setTsReset] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [shake, setShake] = useState(0);
  const menuPath = `/ban/${encodeURIComponent(tableCode)}/thuc-don`;
  const checkEntry = useCallback(
    async (k: string, quiet = false) => {
      try {
        const entry = await TableModel.checkEntry(tableCode, k);
        setLabel(entry.table.label);
        setPhase(entry.entryState === 'open' ? 'form' : 'not-open');
      } catch (error) {
        if (isApiError(error, 404) || isApiError(error, 400)) setPhase('invalid');
        else if (!quiet) {
          setCheckError(errorText(error));
          setPhase('error');
        }
      }
    },
    [tableCode],
  );
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Link "Vào lại bàn" không mang k thì dùng link QR đã lưu của đúng bàn này.
      let k = tableKey;
      const saved = readLocal<{ code: string; k: string }>(keys.lastQr);
      if (!k && saved?.code === tableCode) k = saved.k;
      if (!k) return setPhase('invalid');
      setKey(k);
      writeLocal(keys.lastQr, { code: tableCode, k });
      const guest = readLocal<{ name: string; phone: string }>(keys.guest);
      if (guest) {
        setName(guest.name ?? '');
        setPhone(guest.phone ?? '');
      }
      try {
        const session = await DeviceModel.currentSession();
        if (!cancelled && session.table.code === tableCode) return router.replace(menuPath);
      } catch {
        /* chưa có phiên: bình thường */
      }
      if (!cancelled) await checkEntry(k);
    })();
    return () => {
      cancelled = true;
    };
  }, [tableCode, tableKey, router, menuPath, checkEntry]);
  useEffect(() => {
    if (phase !== 'not-open' || !key) return;
    const timer = window.setInterval(() => checkEntry(key, true), 5000);
    return () => window.clearInterval(timer);
  }, [phase, key, checkEntry]);
  const trimmedName = name.trim();
  const nameError = !trimmedName
    ? 'Nhập tên để nhân viên biết món nào của ai.'
    : [...trimmedName].length > 50
      ? 'Tên tối đa 50 ký tự.'
      : '';
  const phoneError = PHONE.test(cleanPhone(phone)) ? '' : 'Số điện thoại gồm 10 số, bắt đầu bằng 0.';
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setTouched(true);
    setFormError('');
    if (nameError || phoneError) {
      setFormError('Kiểm tra lại tên và số điện thoại nhé.');
      return setShake((n) => n + 1);
    }
    if (!token) return setFormError('Đợi xác minh xong rồi bấm lại nhé.');
    setSubmitting(true);
    try {
      await DeviceModel.activate({
        body: {
          tableCode,
          tableKey: key,
          guestName: trimmedName,
          phoneNumber: cleanPhone(phone),
          turnstileToken: token,
        },
      });
      writeLocal(keys.guest, { name: trimmedName, phone: cleanPhone(phone) });
      setPhase('done');
      window.setTimeout(() => router.replace(menuPath), 900);
    } catch (error) {
      setTsReset((n) => n + 1); // token đã dùng, lấy token mới
      if (isApiError(error, 429)) setPhase('blocked');
      else if (isApiError(error) && error.code === 'TABLE_NOT_OPEN') setPhase('not-open');
      else if (isApiError(error, 404)) setPhase('invalid');
      else {
        setFormError(errorText(error));
        setShake((n) => n + 1);
      }
    } finally {
      setSubmitting(false);
    }
  }
  const ready = phase === 'form' && !submitting && tsStatus === 'verified';
  return {
    phase,
    setPhase,
    checkError,
    label,
    key,
    name,
    setName,
    phone,
    setPhone,
    touched,
    setToken,
    tsStatus,
    setTsStatus,
    tsReset,
    setTsReset,
    submitting,
    formError,
    setFormError,
    shake,
    menuPath,
    checkEntry,
    trimmedName,
    nameError,
    phoneError,
    submit,
    ready,
  };
}
