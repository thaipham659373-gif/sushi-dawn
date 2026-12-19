// =============================================================================
// MIDDLEWARE · Xác thực người gọi API
// -----------------------------------------------------------------------------
// Đọc token (cookie HttpOnly hoặc Bearer), hỏi Model xem token thuộc ai:
//   máy khách (device) · chương trình in (agent) · tài khoản nhân viên / quản lý (account).
// Nhân viên chỉ được làm việc trong mạng của quán (STAFF_NETWORKS).
// =============================================================================
import type { Request } from 'express';
import * as AccountModel from '../models/account.model.js';
import type { Databases } from '../models/db.js';
import * as DeviceModel from '../models/device.model.js';
import * as PrintModel from '../models/print.model.js';
import type { Actor } from '../models/shared/context.js';
import { check } from '../utils/errors.js';
import { staffNetwork } from '../utils/network.js';

export async function authenticate(
  db: Databases,
  req: Request,
  permission: string,
): Promise<Actor> {
  if (permission === 'public') return { kind: 'account', id: 'public' };
  const credential = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  check(credential, 'Cần Bearer token hợp lệ', 401, 'UNAUTHENTICATED');
  if (permission === 'device') {
    const d = await DeviceModel.findByToken(db, credential);
    check(d, 'Phiên thiết bị không hợp lệ hoặc lượt đã đóng', 401);
    check(
      d.guest_name && d.phone_number,
      'Guest information required',
      403,
      'CUSTOMER_INFORMATION_REQUIRED',
    );
    if (!d.last_seen_at || Date.now() - new Date(d.last_seen_at).getTime() >= 60_000)
      await DeviceModel.touch(db, d.id);
    return { kind: 'device', id: d.id, visitId: d.visit_id };
  }
  if (permission === 'agent') {
    const a = await PrintModel.findAgentByToken(db, credential);
    check(a, 'Phiên máy in không hợp lệ', 401);
    return { kind: 'agent', id: a.id };
  }
  const a = await AccountModel.findBySessionToken(db, credential);
  check(a, 'Phiên đăng nhập không hợp lệ', 401);
  if (permission !== 'account' && permission !== 'internal')
    check(a.role === permission, 'Không có quyền thực hiện thao tác', 403, 'FORBIDDEN');
  if (a.role === 'staff')
    check(
      staffNetwork(req.ip ?? ''),
      'Nhân viên chỉ được truy cập từ mạng đã cấu hình',
      403,
      'NETWORK_DENIED',
    );
  return { kind: 'account', id: a.id, role: a.role, sessionId: a.session_id };
}
