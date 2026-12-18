'use client';

import { useGuest } from '@/controllers/guest/GuestProvider';
import { errorText } from '@/models/api';
import { keys, readLocal } from '@/models/local';
import * as RequestModel from '@/models/request.model';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

/** Controller của GuestShell: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useGuestShell() {
  const { tableCode, session, csrf, notify } = useGuest();
  const pathname = usePathname();
  const base = `/ban/${encodeURIComponent(tableCode)}`;
  const [calling, setCalling] = useState(false);
  async function callStaff() {
    setCalling(true);
    try {
      // KH12: nếu đã có yêu cầu đang chờ, backend trả lại yêu cầu cũ (không tạo trùng).
      await RequestModel.callStaff({ csrf, body: {} });
      notify('Đã báo nhân viên, bạn đợi chút nhé.');
    } catch (error) {
      notify(errorText(error), { tone: 'error' });
    } finally {
      setCalling(false);
    }
  }
  const lastRead = readLocal<string>(keys.chatRead(session.visit.id));
  const unread =
    !pathname.endsWith('/chat') &&
    !!session.chatLastMessageAt &&
    (!lastRead || Date.parse(session.chatLastMessageAt) > Date.parse(lastRead));
  return { tableCode, pathname, base, calling, callStaff, unread };
}
