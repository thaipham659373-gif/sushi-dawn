'use client';

import { Bell, Check, CheckCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { clock } from '@/lib/format';
import type { AssistanceRequest, Page } from '@/lib/staff-types';
import { uuid } from '@/lib/uuid';
import { useStaff } from './StaffProvider';
import styles from './assistance.module.css';

// Khách bấm "Gọi nhân viên" (KH12) → hàng chờ NV26. Nhân viên bấm Tiếp nhận (NV27) khi đi ra
// bàn, rồi Đã hỗ trợ xong (NV28). Đây là hỗ trợ riêng: xong không có nghĩa đã giao món hay thu tiền.
// Dùng ở màn Bàn ăn (mọi bàn) và chi tiết bàn (truyền visitId để chỉ hiện của bàn đó).

export function AssistancePanel({ visitId }: { visitId?: string }) {
  const { csrf, tables, version, refreshTables, notify } = useStaff();
  const [items, setItems] = useState<AssistanceRequest[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const keysRef = useRef(new Map<string, string>());

  const load = useCallback(async () => {
    const filter = visitId ? `&visitId=${visitId}` : '';
    try {
      const [pending, accepted] = await Promise.all([
        api<Page<AssistanceRequest>>('GET', `/staff/assistance-requests?status=pending&limit=100${filter}`),
        api<Page<AssistanceRequest>>('GET', `/staff/assistance-requests?status=accepted&limit=100${filter}`),
      ]);
      setItems([...pending.items, ...accepted.items]);
    } catch {
      /* giữ danh sách cũ; lần cập nhật sau thử lại */
    }
  }, [visitId]);

  // Tải lại khi danh sách bàn đổi (số yêu cầu hỗ trợ nằm trong NV01) và định kỳ 20 giây.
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
      await api('POST', `/staff/assistance-requests/${request.id}/${action}`, {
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

  if (!items.length) return null;
  const waiting = items.filter((r) => r.status === 'pending').length;

  return (
    <section className={styles.panel} aria-labelledby="sd-assist-title">
      <header className={styles.head}>
        <h2 id="sd-assist-title">
          <Bell size={19} aria-hidden="true" />
          Khách gọi nhân viên
        </h2>
        {waiting ? (
          <span className={styles.badge}>
            <i aria-hidden="true" />
            {waiting} yêu cầu đang chờ
          </span>
        ) : null}
      </header>
      <ul className={styles.list}>
        {items.map((request) => {
          const accepted = request.status === 'accepted';
          const acceptedAt = request.acceptedAt ?? request.tiepNhanLuc;
          return (
            <li key={request.id} className={styles.row}>
              <div>
                <p className={styles.title}>
                  {codeOf(request.visitId)} · {accepted ? 'Đang hỗ trợ' : 'Cần hỗ trợ'}
                </p>
                <p className={styles.meta}>
                  {request.guestName ? `${request.guestName} gửi lúc ` : 'Gửi lúc '}
                  <span className="num">{clock(request.createdAt)}</span>
                  {accepted && acceptedAt ? (
                    <>
                      {' · Đã tiếp nhận lúc '}
                      <span className="num">{clock(acceptedAt)}</span>
                    </>
                  ) : null}
                </p>
              </div>
              <button
                type="button"
                className={accepted ? 'btn btn-ghost' : 'btn'}
                onClick={() => void act(request)}
                disabled={busy === request.id}
              >
                {accepted ? (
                  <CheckCheck size={18} aria-hidden="true" />
                ) : (
                  <Check size={18} aria-hidden="true" />
                )}
                {accepted ? 'Đã hỗ trợ xong' : 'Tiếp nhận'}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
