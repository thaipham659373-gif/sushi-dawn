'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { errorText } from '@/models/api';
import * as ChatModel from '@/models/chat.model';
import type { Chat } from '@/models/types/staff';
import { useCallback, useEffect, useRef, useState } from 'react';

/** Controller của ChatBox: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useChatBox({ visitId, lastMessageAt }: { visitId: string; lastMessageAt: string | null }) {
  const { csrf, notify, refreshTables } = useStaff();
  const [chat, setChat] = useState<Chat | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);
  const load = useCallback(async () => {
    try {
      setChat(await ChatModel.visitChat(visitId));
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
      await ChatModel.sendStaffMessage(visitId, { body: { text: body }, csrf });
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
  return { chat, text, setText, sending, listRef, send, closed };
}
