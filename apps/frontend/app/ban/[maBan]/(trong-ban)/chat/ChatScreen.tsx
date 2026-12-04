'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorText, isApiError } from '@/lib/api';
import { clock } from '@/lib/format';
import { keys, writeLocal } from '@/lib/local';
import { useGuest } from '../GuestProvider';
import styles from './chat.module.css';

// Màn "Chat với quầy" (thiết kế: khach-chat.dc.html).
// - KH14 GET /guest/current/chat → { closed, messages[] }; cả bàn thấy chung một cuộc chat.
// - KH15 POST /guest/current/chat { text } (1–500 ký tự, tối đa 12 tin/phút mỗi người).
// - Tin mới: SSE đổi session.chatLastMessageAt thì tải lại; thêm tải lại mỗi 15 giây phòng rớt SSE.
// - Tin nhắn chỉ nằm trong bộ nhớ backend, thanh toán xong là xóa.
// Backend chưa trả mã máy gửi tin nên "tin của mình" đoán theo tên khách (2 khách trùng tên sẽ
// cùng hiện bên phải). Đã ghi đề xuất cho backend trong README.

type ChatMessage = {
  id: string;
  senderRole: 'guest' | 'staff' | string;
  senderName: string;
  text: string;
  sentAt: string;
};
type Chat = { closed: boolean; messages: ChatMessage[] };
type Pending = { id: string; text: string; failed: boolean };

const QUICK = ['Xin thêm nước', 'Xin thêm đũa', 'Xin khăn giấy', 'Thêm nước tương'];
const MAX = 500;

export function ChatScreen() {
  const { session, csrf, refresh, tableCode } = useGuest();
  const [chat, setChat] = useState<Chat | null>(null);
  const [loadError, setLoadError] = useState('');
  const [text, setText] = useState('');
  const [pending, setPending] = useState<Pending[]>([]);
  const [sendError, setSendError] = useState('');
  const visitId = session.visit.id;

  const load = useCallback(async () => {
    try {
      const data = await api<Chat>('GET', '/guest/current/chat');
      setChat(data);
      setLoadError('');
      // Đang mở màn chat = đã đọc hết: tắt chấm đỏ ở tab Chat.
      const last = data.messages.at(-1)?.sentAt;
      if (document.visibilityState === 'visible') writeLocal(keys.chatRead(visitId), last ?? new Date().toISOString());
    } catch (error) {
      if (isApiError(error, 401)) return void refresh();
      setLoadError(errorText(error));
    }
  }, [refresh, visitId]);

  useEffect(() => {
    void load();
  }, [load, session.chatLastMessageAt]);
  useEffect(() => {
    const timer = window.setInterval(load, 15_000);
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  // Có tin mới thì cuộn xuống cuối trang (phần đệm dưới .page chừa chỗ cho ô nhập và thanh tab,
  // nên tin cuối nằm ngay trên ô nhập). Lần đầu cuộn ngay, các lần sau cuộn mượt.
  const count = (chat?.messages.length ?? 0) + pending.length;
  const scrolledOnce = useRef(false);
  useEffect(() => {
    if (!count) return;
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: scrolledOnce.current ? 'smooth' : 'auto',
    });
    scrolledOnce.current = true;
  }, [count]);

  async function send(value: string) {
    const body = value.trim();
    if (!body || body.length > MAX) return;
    const id = `tam-${Date.now()}`;
    setPending((list) => [...list, { id, text: body, failed: false }]);
    setText('');
    setSendError('');
    try {
      await api('POST', '/guest/current/chat', { csrf, body: { text: body } });
      await load();
      setPending((list) => list.filter((p) => p.id !== id));
    } catch (error) {
      setPending((list) => list.map((p) => (p.id === id ? { ...p, failed: true } : p)));
      setSendError(errorText(error));
      if (isApiError(error, 401) || (isApiError(error) && error.code.startsWith('CSRF'))) void refresh();
    }
  }

  const closed = chat?.closed ?? false;
  const mine = (m: ChatMessage) => m.senderRole === 'guest' && m.senderName === session.device.guestName;

  return (
    <div className={styles.page}>
      <header className={`${styles.head} fade-up d1`}>
        <span className={styles.avatar} aria-hidden="true">
          Q
        </span>
        <div>
          <h1>Chat với quầy</h1>
          <p>Nhân viên đang trực · Bàn {tableCode}</p>
        </div>
      </header>
      <p className={`${styles.notice} fade-up d2`}>
        Tin nhắn chỉ lưu trong lượt ăn này và tự xóa khi bàn thanh toán xong. Cả bàn cùng thấy cuộc chat.
      </p>

      <div className={styles.list} aria-live="polite">
        {loadError && !chat ? (
          <div className={styles.empty}>
            <p>{loadError}</p>
            <button type="button" className="btn btn-ghost" onClick={() => void load()}>
              Tải lại
            </button>
          </div>
        ) : !chat ? (
          <p className={styles.empty}>Đang tải tin nhắn…</p>
        ) : chat.messages.length === 0 && pending.length === 0 ? (
          <p className={styles.empty}>Chưa có tin nào. Cần gì cứ nhắn, quầy trả lời ngay.</p>
        ) : null}

        {chat?.messages.map((message) => {
          const me = mine(message);
          const staff = message.senderRole === 'staff';
          return (
            <div key={message.id} className={`${styles.row} ${me ? styles.rowMe : ''}`}>
              {!me ? (
                <span className={styles.who}>
                  {message.senderName} · {staff ? 'Quầy' : 'cùng bàn'}
                </span>
              ) : null}
              <p className={`${styles.bubble} ${me ? styles.me : staff ? styles.staff : styles.other}`}>
                {message.text}
              </p>
              <span className={`${styles.time} num`}>{clock(message.sentAt)}</span>
            </div>
          );
        })}
        {pending.map((p) => (
          <div key={p.id} className={`${styles.row} ${styles.rowMe}`}>
            <p className={`${styles.bubble} ${styles.me} ${styles.sending}`}>{p.text}</p>
            {p.failed ? (
              <button type="button" className={styles.retry} onClick={() => {
                setPending((list) => list.filter((x) => x.id !== p.id));
                void send(p.text);
              }}>
                Chưa gửi được · Gửi lại
              </button>
            ) : (
              <span className={styles.time}>Đang gửi…</span>
            )}
          </div>
        ))}
      </div>

      <div className={styles.composer}>
        {closed ? (
          <p className={styles.closed}>Cuộc trò chuyện đã đóng.</p>
        ) : (
          <>
            <div className={styles.quick} role="group" aria-label="Tin nhắn nhanh">
              {QUICK.map((label) => (
                <button key={label} type="button" className={styles.chip} onClick={() => void send(label)}>
                  {label}
                </button>
              ))}
            </div>
            {sendError ? (
              <p className={styles.error} role="alert">
                {sendError}
              </p>
            ) : null}
            <form
              className={styles.inputRow}
              onSubmit={(event) => {
                event.preventDefault();
                void send(text);
              }}
            >
              <label htmlFor="tin-nhan" className="sr-only">
                Nhập tin nhắn
              </label>
              <input
                id="tin-nhan"
                className={styles.input}
                placeholder="Nhập tin nhắn"
                maxLength={MAX}
                value={text}
                onChange={(e) => setText(e.target.value)}
                enterKeyHint="send"
                autoComplete="off"
              />
              <button type="submit" className={styles.send} disabled={!text.trim()} aria-label="Gửi tin nhắn">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 12l16-8-6 16-2.5-6.5z" />
                </svg>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
