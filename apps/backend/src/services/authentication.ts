/**
 * GHI CHÚ ĐỌC MÃ — src/services/authentication.ts
 * Vai trò: Xác thực token và quyền truy cập.
 * Luồng: Đọc Bearer token → tra phiên theo account/device/agent → kiểm tra hạn, thu hồi và mạng nhân viên → trả Actor.
 * Điểm đọc: authenticateCredential.
 */
import type { Actor } from '../models/context.js';
import type { Databases } from '../models/database.js';
import * as queries from '../repositories/auth.repository.js';
import { check } from '../utils/errors.js';
import { staffNetwork } from '../utils/network.js';
import { digest } from '../utils/security.js';
export async function authenticateCredential(
  db: Databases,
  authorization: string | undefined,
  clientIp: string | undefined,
  permission: string,
): Promise<Actor> {
  if (permission === 'public') return { kind: 'account', id: 'public' };
  const credential = authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  check(credential, 'Cần Bearer token hợp lệ', 401, 'UNAUTHENTICATED');
  if (permission === 'device') {
    const d = await queries.findPhienThietBiForAuthenticate(db.operations, [digest(credential)]);
    check(d, 'Phiên thiết bị không hợp lệ hoặc lượt đã đóng', 401);
    check(
      d.guest_name && d.phone_number,
      'Guest information required',
      403,
      'CUSTOMER_INFORMATION_REQUIRED',
    );
    if (!d.last_seen_at || Date.now() - new Date(d.last_seen_at).getTime() >= 60_000)
      await queries.updatePhienThietBiForAuthenticate(db.operations, [d.id]);
    return { kind: 'device', id: d.id, visitId: d.visit_id };
  }
  if (permission === 'agent') {
    const a = await queries.findTacNhanInForAuthenticate(db.operations, [digest(credential)]);
    check(a, 'Phiên máy in không hợp lệ', 401);
    return { kind: 'agent', id: a.id };
  }
  const a = await queries.findPhienDangNhapForAuthenticate(db.management, [digest(credential)]);
  check(a, 'Phiên đăng nhập không hợp lệ', 401);
  if (permission !== 'account' && permission !== 'internal')
    check(a.role === permission, 'Không có quyền thực hiện thao tác', 403, 'FORBIDDEN');
  if (a.role === 'staff')
    check(
      staffNetwork(clientIp ?? ''),
      'Nhân viên chỉ được truy cập từ mạng đã cấu hình',
      403,
      'NETWORK_DENIED',
    );
  return { kind: 'account', id: a.id, role: a.role, sessionId: a.session_id };
}
