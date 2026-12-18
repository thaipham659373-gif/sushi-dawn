'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { useCommand } from '@/controllers/staff/use-command';
import { errorText } from '@/models/api';
import * as DeviceModel from '@/models/device.model';
import type { DeviceSession } from '@/models/types/staff';
import { useCallback, useEffect, useState } from 'react';

export const PHONE = /^0\d{9}$/;

export type Edit = { id: string; guestName: string; phoneNumber: string; showErrors: boolean };

/** Controller của DevicesScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useDevices({ code }: { code: string }) {
  const { tables, tablesLoaded, version } = useStaff();
  const { run, busy, notify } = useCommand();
  const table = tables.find((t) => t.code === code);
  const visitId = table?.visitId ?? null;
  const [devices, setDevices] = useState<DeviceSession[] | null>(null);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState<Edit | null>(null);
  const [revoke, setRevoke] = useState<{ id: string; reason: string; showErrors: boolean } | null>(null);
  const load = useCallback(async () => {
    if (!visitId) return;
    try {
      const data = await DeviceModel.devicesOfVisit(visitId);
      setDevices(data.devices);
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [visitId]);
  useEffect(() => {
    setDevices(null);
  }, [visitId]);
  useEffect(() => {
    void load();
  }, [load, version]);
  const saveEdit = async () => {
    if (!edit) return;
    const name = edit.guestName.trim();
    const phone = edit.phoneNumber.trim();
    if (!name || !PHONE.test(phone)) return setEdit({ ...edit, showErrors: true });
    const ok = await run(
      'edit',
      DeviceModel.updateDevice(edit.id, {
        guestName: name,
        phoneNumber: phone,
      }),
    );
    if (!ok) return;
    notify('Đã sửa thông tin khách.');
    setEdit(null);
    await load();
  };

  const saveRevoke = async (device: DeviceSession) => {
    if (!revoke) return;
    if (!revoke.reason.trim()) return setRevoke({ ...revoke, showErrors: true });
    const ok = await run(
      'revoke',
      DeviceModel.revokeDevice(device.id, {
        reason: revoke.reason.trim(),
      }),
    );
    if (!ok) return;
    notify(`Đã thu hồi máy của ${device.guestName ?? 'khách'}. Các máy khác vẫn dùng bình thường.`);
    setRevoke(null);
    await load();
  };

  return {
    saveEdit,
    saveRevoke,
    tablesLoaded,
    run,
    busy,
    notify,
    table,
    visitId,
    devices,
    error,
    edit,
    setEdit,
    revoke,
    setRevoke,
    load,
  };
}
