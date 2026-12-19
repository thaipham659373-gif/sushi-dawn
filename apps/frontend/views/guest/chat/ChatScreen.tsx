'use client';

import { MAX, useChat } from '@/controllers/guest/use-chat';
import { clock } from '@/views/shared/format';
import styles from '@/views/guest/chat/chat.module.css';

// Màn "Chat với quầy" (thiết kế: khach-chat.dc.html).
// - KH14 GET /guest/current/chat → { closed, messages[] }; cả bàn thấy chung một cuộc chat.
// - KH15 POST /guest/current/chat { text } (1–500 ký tự, tối đa 12 tin/phút mỗi người).
// - Tin mới: SSE đổi session.chatLastMessageAt thì tải lại; thêm tải lại mỗi 15 giây phòng rớt SSE.
// - Tin nhắn chỉ nằm trong bộ nhớ backend, thanh toán xong là xóa.
// Backend chưa trả mã máy gửi tin nên "tin của mình" đoán theo tên khách (2 khách trùng tên sẽ
// cùng hiện bên phải). Đã ghi đề xuất cho backend trong README.
const QUICK = ['Xin thêm nước', 'Xin thêm đũa', 'Xin khăn giấy', 'Thêm nước tương'];

export function ChatScreen() {
  const {
    tableCode,
    chat,
    loadError,
    text,
    setText,
    pending,
    setPending,
    sendError,
    load,
    send,
    closed,
    mine,
  } = useChat();
  // Có tin mới thì cuộn xuống cuối trang (phần đệm dưới .page chừa chỗ cho ô nhập và thanh tab,
  // nên tin cuối nằm ngay trên ô nhập). Lần đầu cuộn ngay, các lần sau cuộn mượt.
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
              <button
                type="button"
                className={styles.retry}
                onClick={() => {
                  setPending((list) => list.filter((x) => x.id !== p.id));
                  void send(p.text);
                }}
              >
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
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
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
