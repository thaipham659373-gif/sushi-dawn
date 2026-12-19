// =============================================================================
// MODEL · Chat giữa bàn và quầy. Lưu tạm trong bộ nhớ máy chủ theo lượt; thu đủ tiền là xóa.
// =============================================================================
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { ApiError, check } from '../utils/errors.js';
import { one } from './db.js';
import { lockVisit, type Context } from './shared/context.js';

interface Message {
  id: string;
  senderRole: 'guest' | 'staff';
  text: string;
  senderName: string | null;
  deviceSessionId?: string;
  phoneNumber?: string | null;
  sentAt: string;
}

const chats = new Map<string, Message[]>();
const limits = new Map<string, { until: number; total: number; senders: Map<string, number> }>();
const messageBody = z.object({ text: z.string().trim().min(1).max(500) });

export function lastVisitMessage(visitId?: string) {
  return visitId ? chats.get(visitId)?.at(-1) : undefined;
}

export function clearVisitChat(visitId: string) {
  chats.delete(visitId);
  limits.delete(visitId);
}

export function visitChat(x: Context, send: boolean) {
  const { db, actor } = x;
  const isGuest = actor.kind === 'device';
  const visitId = isGuest ? actor.visitId : x.params.visitId;
  check(visitId, 'Không tìm thấy lượt', 404);
  const input = send ? messageBody.parse(x.body) : undefined;

  return db.operations.transaction(async (c) => {
    // Billing and visit closure use the same row lock.
    const visit = await lockVisit(c, visitId, false);
    let device;
    if (isGuest) {
      device = await one(
        c,
        'SELECT ma_id,ten_khach,so_dien_thoai FROM buffet.phien_thiet_bi WHERE ma_id=$1 AND luot_buffet_id=$2 AND thu_hoi_luc IS NULL',
        [actor.id, visitId],
      );
      check(device, 'Phiên thiết bị đã hết hiệu lực', 401);
    }
    const paid =
      visit.status === 'open' &&
      (await one(
        db.finance,
        "SELECT ma_id FROM buffet.hoa_don WHERE luot_buffet_id=$1 AND trang_thai='paid'",
        [visitId],
      ));
    if (visit.status !== 'open' || paid) {
      clearVisitChat(visitId);
      check(!send, 'Cuộc trò chuyện đã kết thúc.', 409, 'CHAT_CLOSED');
      return { closed: true, messages: [] };
    }

    const messages = chats.get(visitId) ?? [];
    if (!input)
      return {
        closed: false,
        messages: isGuest
          ? messages.map(({ deviceSessionId, phoneNumber, ...message }) => message)
          : [...messages],
      };

    const account = isGuest
      ? null
      : await one(db.management, 'SELECT ten_hien_thi FROM buffet.tai_khoan WHERE ma_id=$1', [
          actor.id,
        ]);
    const now = Date.now();
    let limit = limits.get(visitId);
    if (!limit || limit.until <= now) {
      limit = { until: now + 60_000, total: 0, senders: new Map() };
      limits.set(visitId, limit);
    }
    const sender = actor.kind + ':' + actor.id;
    const count = limit.senders.get(sender) ?? 0;
    if (count >= 12 || limit.total >= 60)
      throw new ApiError(429, 'CHAT_RATE_LIMIT', 'Bạn gửi tin quá nhanh. Vui lòng thử lại sau.');
    limit.senders.set(sender, count + 1);
    limit.total++;
    messages.push({
      id: randomUUID(),
      senderRole: isGuest ? 'guest' : 'staff',
      senderName: device?.guest_name ?? account?.display_name ?? null,
      ...(isGuest ? { deviceSessionId: actor.id, phoneNumber: device?.phone_number ?? null } : {}),
      text: input.text,
      sentAt: new Date(
        Math.max(now, Date.parse(messages.at(-1)?.sentAt ?? new Date(0).toISOString()) + 1),
      ).toISOString(),
    });
    if (messages.length > 100) messages.shift();
    chats.set(visitId, messages);
    return { accepted: true };
  });
}
