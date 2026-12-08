'use client';

import { Send } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { clock } from '@/lib/format';
import type { ChatMessage } from '@/lib/staff-types';
import { useStaff } from '../../StaffProvider';
import ui from '@/components/noi-bo/ui.module.css';
import styles from './chat.module.css';

// Chat với khách của một lượt (NV47 đọc, NV48 gửi). Tin nằm trong bộ nhớ máy chủ và bị xóa khi
// thu đủ tiền hoặc đóng lượt. Tải lại khi bàn có tin mới (chatLastMessageAt trong NV01 qua SSE)
// và mỗi 10 giây.

const QUICK = ['Dạ, nhân viên ra ngay ạ.', 'Dạ, quầy đã nhận yêu cầu ạ.', 'Món đang được bếp chuẩn bị ạ.'];

type Chat = { closed: boolean; messages: (ChatMessage & { phoneNumber?: string | null })[] };

export function ChatBox({ visitId, lastMessageAt }: { visitId: string; lastMessageAt: string | null }) {
  const { csrf, notify, refreshTables } = useStaff();
  const [chat, setChat] = useState<Chat | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  const load = useCallback(async () => {
    try {
      setChat(await api<Chat>('GET', `/staff/visits/${visitId}/chat`));
    } catch {
      /* giữ tin cũ, lần sau thử lại */
    }
  }, [visitId]);

  useEffect(() => {
    void load();
  }, [load, lastMessageAt]);
  useEffect(() => {
    const timer = window.setInterval(() => void load(), 10_000);
    return () => window.clearInterval(timer);
  }, [load]);

  // Có tin mới thì cuộn khung chat xuống cuối (chỉ cuộn trong khung, không cuộn cả trang).
  useEffect(() => {
    const count = chat?.messages.length ?? 0;
    if (count !== lastCount.current && listRef.current)
      listRef.current.scrollTop = listRef.current.scrollHeight;
    lastCount.current = count;
  }, [chat]);

  const send = async (value: string) => {
    const body = value.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await api('POST', `/staff/visits/${visitId}/chat`, { body: { text: body }, csrf });
      setText('');
      await load();
      void refreshTables(); // tắt nhãn "Tin nhắn mới" của bàn
    } catch (e) {
      notify(errorText(e), 'error');
    } finally {
      setSending(false);
    }
  };

  const closed = chat?.closed ?? false;

  return (
    <section className={`${ui.box} ${styles.box}`} id="chat" aria-labelledby="sd-chat-title">
      <h2 id="sd-chat-title">Chat với khách</h2>
      <p className={ui.boxText}>Cả bàn thấy chung. Tin tự xóa khi thu đủ tiền hoặc đóng lượt.</p>
      <div className={styles.list} ref={listRef} aria-live="polite">
        {chat === null ? (
          <p className={styles.empty}>Đang tải…</p>
        ) : closed ? (
          <p className={styles.empty}>Cuộc trò chuyện đã đóng.</p>
        ) : chat.messages.length === 0 ? (
          <p className={styles.empty}>Chưa có tin nhắn. Khách nhắn ở tab Chat trên điện thoại.</p>
        ) : (
          chat.messages.map((m) => (
            <div key={m.id} className={m.senderRole === 'staff' ? styles.mine : styles.theirs}>
              <span className={styles.who}>
                {m.senderRole === 'staff'
                  ? `Quầy${m.senderName ? ' · ' + m.senderName : ''}`
                  : (m.senderName ?? 'Khách')}
                {' · '}
                <span className="num">{clock(m.sentAt)}</span>
              </span>
              <p>{m.text}</p>
            </div>
          ))
        )}
      </div>
      {!closed ? (
        <>
          <div className={styles.quick}>
            {QUICK.map((q) => (
              <button key={q} type="button" onClick={() => void send(q)} disabled={sending}>
                {q}
              </button>
            ))}
          </div>
          <form
            className={styles.composer}
            onSubmit={(e) => {
              e.preventDefault();
              void send(text);
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              placeholder="Nhắn cho khách…"
              aria-label="Tin nhắn cho khách"
            />
            <button type="submit" className="btn" disabled={sending || !text.trim()} aria-label="Gửi tin">
              <Send size={17} aria-hidden="true" />
              Gửi
            </button>
          </form>
        </>
      ) : null}
    </section>
  );
}
