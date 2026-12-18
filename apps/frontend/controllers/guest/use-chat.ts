'use client';

import { useGuest } from '@/controllers/guest/GuestProvider';
import { errorText, isApiError } from '@/models/api';
import * as ChatModel from '@/models/chat.model';
import { keys, writeLocal } from '@/models/local';
import type { Chat, ChatMessage } from '@/models/types/guest';
import { useCallback, useEffect, useRef, useState } from 'react';

export type Pending = { id: string; text: string; failed: boolean };

export const MAX = 500;

/** Controller của ChatScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useChat() {
  const { session, csrf, refresh, tableCode } = useGuest();
  const [chat, setChat] = useState<Chat | null>(null);
  const [loadError, setLoadError] = useState('');
  const [text, setText] = useState('');
  const [pending, setPending] = useState<Pending[]>([]);
  const [sendError, setSendError] = useState('');
  const visitId = session.visit.id;
  const load = useCallback(async () => {
    try {
      const data = await ChatModel.guestChat();
      setChat(data);
      setLoadError('');
      // Đang mở màn chat = đã đọc hết: tắt chấm đỏ ở tab Chat.
      const last = data.messages.at(-1)?.sentAt;
      if (document.visibilityState === 'visible')
        writeLocal(keys.chatRead(visitId), last ?? new Date().toISOString());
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
      await ChatModel.sendGuestMessage({ csrf, body: { text: body } });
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
  return {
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
  };
}
