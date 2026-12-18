'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { errorText } from '@/models/api';
import * as RequestModel from '@/models/request.model';
import type { AssistanceRequest } from '@/models/types/staff';
import { uuid } from '@/models/uuid';
import { useCallback, useEffect, useRef, useState } from 'react';

/** Controller của AssistancePanel: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useAssistancePanel({ visitId }: { visitId?: string }) {
  const { csrf, tables, version, refreshTables, notify } = useStaff();
  const [items, setItems] = useState<AssistanceRequest[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const keysRef = useRef(new Map<string, string>());
  const load = useCallback(async () => {
    const filter = visitId ? `&visitId=${visitId}` : '';
    try {
      const [pending, accepted] = await Promise.all([
        RequestModel.pendingAssistance(filter),
        RequestModel.acceptedAssistance(filter),
      ]);
      setItems([...pending.items, ...accepted.items]);
    } catch {
      /* giữ danh sách cũ; lần cập nhật sau thử lại */
    }
  }, [visitId]);
  useEffect(() => {
    void load();
  }, [load, version]);
  useEffect(() => {
    const timer = window.setInterval(() => void load(), 20_000);
    return () => window.clearInterval(timer);
  }, [load]);
  const act = async (request: AssistanceRequest) => {
    const accept = request.status === 'pending';
    const action = accept ? 'acceptance' : 'completion';
    const keyName = `${request.id}:${action}`;
    if (!keysRef.current.has(keyName)) keysRef.current.set(keyName, uuid());
    setBusy(request.id);
    try {
      await RequestModel.answerAssistance(request.id, action, {
        body: {},
        csrf,
        idempotencyKey: keysRef.current.get(keyName),
      });
      notify(accept ? `Đã tiếp nhận yêu cầu của ${codeOf(request.visitId)}.` : 'Đã ghi hỗ trợ xong.');
    } catch (error) {
      notify(errorText(error), 'error');
    } finally {
      setBusy(null);
      await Promise.all([load(), refreshTables()]);
    }
  };
  const codeOf = (id: string) => {
    const table = tables.find((t) => t.visitId === id);
    return table ? `Bàn ${table.code}` : 'Bàn';
  };
  return { items, busy, act, codeOf };
}
