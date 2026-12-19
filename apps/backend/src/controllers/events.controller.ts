/**
 * GHI CHÚ ĐỌC MÃ — src/controllers/events.controller.ts
 * Vai trò: Duy trì kết nối cập nhật trạng thái SSE.
 * Luồng: Mở luồng → gửi reset và heartbeat → mỗi 2 giây kiểm tra phiên, đọc trạng thái → gửi khi thay đổi → dọn timer khi đóng.
 * Điểm đọc: eventsController.
 */
import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { authenticate } from '../middlewares/auth.js';
import type { UIContext } from '../models/context.js';
import { camel } from '../services/ui-common.js';
import { uiOperations } from '../services/ui-operations.js';
export function eventsController(
  req: Request,
  res: Response,
  x: UIContext,
  id: string,
  permission: string,
) {
  const { db } = x;
  res.status(200).set({
    'Content-Type': 'text/event-stream',
    'X-Accel-Buffering': 'no',
    Connection: 'keep-alive',
    'Cache-Control': 'no-store',
  });
  res.flushHeaders();
  res.write('retry: 3000\nevent: reset\ndata: {"durableReplay":false}\n\n');
  const heartbeat = setInterval(() => {
    if (!res.destroyed && !res.writableEnded) res.write(': ping\n\n');
  }, env.sseHeartbeatMs);
  let last = '',
    busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await authenticate(db, req, permission);
      const data = id === 'HT01' ? await uiOperations('KH02', x) : await uiOperations('NV01', x);
      const { serverTime, ...state } = data;
      const encoded = JSON.stringify(camel(state));
      if (!res.destroyed && !res.writableEnded && encoded !== last) {
        res.write('event: state\ndata: ' + JSON.stringify(camel(data)) + '\n\n');
        last = encoded;
      }
    } catch {
      clearInterval(timer);
      clearInterval(heartbeat);
      if (!res.destroyed && !res.writableEnded) res.end('event: session-ended\ndata: {}\n\n');
    } finally {
      busy = false;
    }
  }, 2000);
  res.once('close', () => {
    clearInterval(timer);
    clearInterval(heartbeat);
  });
  return;
}
