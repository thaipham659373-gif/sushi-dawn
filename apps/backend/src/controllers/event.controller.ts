// =============================================================================
// CONTROLLER · Luồng sự kiện thời gian thực (HT01 khách, HT02 nhân viên) và kết quả lệnh (HT03–HT05)
// -----------------------------------------------------------------------------
// Cứ 2 giây hỏi Model trạng thái mới (giống KH02 / NV01); có thay đổi mới gửi cho trình duyệt.
// Phiên hết hiệu lực (lượt đóng, máy bị thu hồi, đăng xuất) -> gửi session-ended rồi đóng luồng.
// =============================================================================
import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import * as DeviceModel from '../models/device.model.js';
import * as ReceiptModel from '../models/receipt.model.js';
import type { UIContext } from '../models/shared/context.js';
import * as TableModel from '../models/table.model.js';
import { camel } from '../utils/case.js';
import { endSession, openStream, sendPing, sendState, streamOpen } from '../views/sse.view.js';

function stream(load: (x: UIContext) => Promise<any>) {
  return async (x: UIContext, _req: Request, res: Response) => {
    const reauth = res.locals.reauth as () => Promise<unknown>;
    openStream(res);
    const heartbeat = setInterval(() => sendPing(res), env.sseHeartbeatMs);
    let last = '',
      busy = false;
    const timer = setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        await reauth(); // phiên hết hạn / máy bị thu hồi -> nhảy xuống catch, đóng luồng
        const data = await load(x);
        const { serverTime, ...state } = data;
        const encoded = JSON.stringify(camel(state));
        if (streamOpen(res) && encoded !== last) {
          sendState(res, data);
          last = encoded;
        }
      } catch {
        clearInterval(timer);
        clearInterval(heartbeat);
        endSession(res);
      } finally {
        busy = false;
      }
    }, 2000);
    res.once('close', () => {
      clearInterval(timer);
      clearInterval(heartbeat);
    });
  };
}

/** HT01 · Sự kiện của máy khách (trạng thái lượt). */
export const guestEvents = stream((x) => DeviceModel.currentSession(x));
/** HT02 · Sự kiện của nhân viên (danh sách bàn). */
export const staffEvents = stream((x) => TableModel.listForStaff(x));
/** HT03 / HT04 / HT05 · Kết quả một lệnh đã gửi (khi mất mạng giữa chừng). */
export const commandResult = (x: UIContext) =>
  ReceiptModel.commandResult(x, String(x.query.operation ?? ''), x.params.requestKey!);
