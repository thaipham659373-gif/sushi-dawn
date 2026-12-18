'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { errorText, isApiError } from '@/models/api';
import * as BankAccountModel from '@/models/bank-account.model';
import { BANKS, holderName } from '@/models/banks';
import type { BankAccount, BankConfig } from '@/models/types/manager';
import { uuid } from '@/models/uuid';
import { useCallback, useEffect, useRef, useState } from 'react';

export const OTHER = 'other';

export type Form = {
  choice: string;
  otherName: string;
  otherBin: string;
  accountNumber: string;
  holder: string;
};

export const emptyForm: Form = {
  choice: '',
  otherName: '',
  otherBin: '',
  accountNumber: '',
  holder: '',
};

export function formFrom(bank: BankAccount | null): Form {
  if (!bank) return emptyForm;
  const known = BANKS.find((b) => b.bin === bank.bankBin);
  return {
    choice: known ? known.bin : OTHER,
    otherName: known ? '' : bank.bankName,
    otherBin: known ? '' : bank.bankBin,
    accountNumber: bank.accountNumber,
    holder: bank.accountHolder,
  };
}

/** Controller của BankScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useBank() {
  const { csrf, notify, handleAuthError } = useManager();
  const [config, setConfig] = useState<BankConfig | null>(null);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Form>(emptyForm);
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [qrFailed, setQrFailed] = useState(false);
  const idem = useRef<{ signature: string; key: string } | null>(null);
  const load = useCallback(async () => {
    try {
      const data = await BankAccountModel.bankAccount();
      setConfig(data);
      setLoadError('');
      return data;
    } catch (e) {
      if (!handleAuthError(e)) setLoadError(errorText(e));
      return null;
    }
  }, [handleAuthError]);
  useEffect(() => {
    void load();
  }, [load]);
  const bank = config?.bankAccount ?? null;
  const showForm = !!config && (editing || !bank);
  const startEdit = () => {
    setForm(formFrom(bank));
    setConfirmed(false);
    setError('');
    setEditing(true);
  };
  const set = (patch: Partial<Form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setConfirmed(false);
    setError('');
  };
  const known = BANKS.find((b) => b.bin === form.choice);
  const bankName = known ? known.name : form.otherName.trim();
  const bankBin = known ? known.bin : form.otherBin;
  const holder = holderName(form.holder);
  const problems = {
    choice: form.choice ? '' : 'Chọn ngân hàng.',
    otherName: form.choice === OTHER && !form.otherName.trim() ? 'Nhập tên ngân hàng.' : '',
    otherBin: form.choice === OTHER && !/^\d{6}$/.test(form.otherBin) ? 'Mã BIN gồm đúng 6 chữ số.' : '',
    accountNumber: /^\d{6,19}$/.test(form.accountNumber) ? '' : 'Số tài khoản gồm 6–19 chữ số.',
    holder: holder.length >= 2 ? '' : 'Nhập tên chủ tài khoản.',
  };
  const firstProblem = Object.values(problems).find(Boolean) ?? '';
  const unchanged =
    !!bank &&
    bank.bankBin === bankBin &&
    bank.bankName === bankName &&
    bank.accountNumber === form.accountNumber &&
    bank.accountHolder === holder;
  const blockedReason = firstProblem
    ? firstProblem
    : unchanged
      ? 'Thông tin chưa thay đổi so với tài khoản đang dùng.'
      : !confirmed
        ? 'Đánh dấu ô xác nhận đã đối chiếu.'
        : '';
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || blockedReason || !config) return;
    const body = { bankName, bankBin, accountNumber: form.accountNumber, accountHolder: holder };
    const signature = JSON.stringify([body, config.etag]);
    if (idem.current?.signature !== signature) idem.current = { signature, key: uuid() };
    setSaving(true);
    setError('');
    try {
      const data = await BankAccountModel.saveBankAccount({
        body,
        csrf,
        idempotencyKey: idem.current.key,
        headers: config.etag ? { 'If-Match': config.etag } : { 'If-None-Match': '*' },
      });
      idem.current = null;
      setConfig(data);
      setEditing(false);
      setQrFailed(false);
      notify('Đã lưu tài khoản nhận chuyển khoản.');
    } catch (e) {
      if (handleAuthError(e)) return;
      if (isApiError(e, 412) || isApiError(e, 428)) {
        idem.current = null;
        await load();
        setError('Cấu hình vừa được đổi ở nơi khác. Đã tải lại bản mới nhất, kiểm tra rồi lưu lại.');
      } else setError(errorText(e));
    } finally {
      setSaving(false);
    }
  };
  return {
    config,
    loadError,
    setEditing,
    form,
    confirmed,
    setConfirmed,
    saving,
    error,
    qrFailed,
    setQrFailed,
    load,
    bank,
    showForm,
    startEdit,
    set,
    known,
    bankName,
    bankBin,
    holder,
    problems,
    firstProblem,
    unchanged,
    blockedReason,
    save,
  };
}
