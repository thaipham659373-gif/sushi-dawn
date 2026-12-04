import type { Request } from 'express';
import type { Actor } from '../services/context.js';
import type { Databases } from '../repositories/database.js';
import { one } from '../repositories/database.js';
import { digest } from '../utils/security.js';
import { check } from '../utils/errors.js';
import { env } from '../config/env.js';
import ipaddr from 'ipaddr.js';
export function staffNetwork(ip: string) {
  try {
    let addr = ipaddr.parse(ip);
    if (addr.kind() === 'ipv6' && (addr as ipaddr.IPv6).isIPv4MappedAddress())
      addr = (addr as ipaddr.IPv6).toIPv4Address();
    return env.networks.some((range) => {
      const [net, bits] = ipaddr.parseCIDR(range.trim());
      return net.kind() === addr.kind() && addr.match(net, bits);
    });
  } catch {
    return false;
  }
}
export async function authenticate(
  db: Databases,
  req: Request,
  permission: string,
): Promise<Actor> {
  if (permission === 'public') return { kind: 'account', id: 'public' };
  const credential = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  check(credential, 'Cần Bearer token hợp lệ', 401, 'UNAUTHENTICATED');
  if (permission === 'device') {
    const d = await one(
      db.operations,
      `SELECT d.* FROM buffet.phien_thiet_bi d JOIN buffet.luot_buffet v ON v.ma_id=d.luot_buffet_id WHERE d.ma_bam_token=$1 AND d.thu_hoi_luc IS NULL AND v.trang_thai='open'`,
      [digest(credential)],
    );
    check(d, 'Phiên thiết bị không hợp lệ hoặc lượt đã đóng', 401);
    check(
      d.guest_name && d.phone_number,
      'Guest information required',
      403,
      'CUSTOMER_INFORMATION_REQUIRED',
    );
    if (!d.last_seen_at || Date.now() - new Date(d.last_seen_at).getTime() >= 60_000)
      await db.operations.query(
        "UPDATE buffet.phien_thiet_bi SET truy_cap_gan_nhat_luc=clock_timestamp() WHERE ma_id=$1 AND thu_hoi_luc IS NULL AND (truy_cap_gan_nhat_luc IS NULL OR truy_cap_gan_nhat_luc <= now()-interval '1 minute')",
        [d.id],
      );
    return { kind: 'device', id: d.id, visitId: d.visit_id };
  }
  if (permission === 'agent') {
    const a = await one(
      db.operations,
      'SELECT ma_id FROM buffet.tac_nhan_in WHERE ma_bam_token=$1 AND dang_hoat_dong AND thu_hoi_luc IS NULL',
      [digest(credential)],
    );
    check(a, 'Phiên máy in không hợp lệ', 401);
    return { kind: 'agent', id: a.id };
  }
  const a = await one(
    db.management,
    `SELECT a.ma_id,a.vai_tro,s.ma_id AS session_id FROM buffet.phien_dang_nhap s JOIN buffet.tai_khoan a ON a.ma_id=s.tai_khoan_id WHERE s.ma_bam_token=$1 AND s.thu_hoi_luc IS NULL AND s.het_han_luc>now() AND a.dang_hoat_dong`,
    [digest(credential)],
  );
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
export function ownVisit(x: { actor: Actor; params: Record<string, string> }) {
  if (x.actor.kind === 'device')
    check(x.params.visitId === x.actor.visitId, 'Thiết bị không thuộc lượt này', 403);
}
