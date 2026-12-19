// =============================================================================
// VIEW · Luồng sự kiện (Server-Sent Events)
// -----------------------------------------------------------------------------
// Trình duyệt mở EventSource và nhận các sự kiện:
//   state          : trạng thái mới (giống KH02 / NV01), chỉ gửi khi có thay đổi
//   session-ended  : phiên đã kết thúc (lượt đóng / máy bị thu hồi / đăng xuất)
//   ": ping"       : giữ kết nối, không làm gì
// =============================================================================
import type { Response } from 'express';
import { camel } from '../utils/case.js';

export function openStream(res: Response) {
  res.status(200).set({
    'Content-Type': 'text/event-stream',
    'X-Accel-Buffering': 'no',
    Connection: 'keep-alive',
    'Cache-Control': 'no-store',
  });
  res.flushHeaders();
  res.write('retry: 3000\nevent: reset\ndata: {"durableReplay":false}\n\n');
}

export const streamOpen = (res: Response) => !res.destroyed && !res.writableEnded;

export function sendPing(res: Response) {
  if (streamOpen(res)) res.write(': ping\n\n');
}

export function sendState(res: Response, data: unknown) {
  if (streamOpen(res)) res.write('event: state\ndata: ' + JSON.stringify(camel(data)) + '\n\n');
}

export function endSession(res: Response) {
  if (streamOpen(res)) res.end('event: session-ended\ndata: {}\n\n');
}
