'use client';

import { useAssistancePanel } from '@/controllers/staff/use-assistance-panel';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { clock } from '@/views/shared/format';
import styles from '@/views/staff/tables/assistance.module.css';

// Khách bấm "Gọi nhân viên" (KH12) → hàng chờ NV26. Nhân viên bấm Tiếp nhận (NV27) khi đi ra
// bàn, rồi Đã hỗ trợ xong (NV28). Đây là hỗ trợ riêng: xong không có nghĩa đã giao món hay thu tiền.
// Dùng ở màn Bàn ăn (mọi bàn) và chi tiết bàn (truyền visitId để chỉ hiện của bàn đó).

export function AssistancePanel({ visitId }: { visitId?: string }) {
  const { items, busy, act, codeOf } = useAssistancePanel({ visitId });
  // Tải lại khi danh sách bàn đổi (số yêu cầu hỗ trợ nằm trong NV01) và định kỳ 20 giây.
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
