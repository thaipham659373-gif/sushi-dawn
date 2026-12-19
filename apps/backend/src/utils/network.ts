// =============================================================================
// TIỆN ÍCH · Kiểm tra IP có thuộc mạng của quán (STAFF_NETWORKS) không
// -----------------------------------------------------------------------------
// Nhân viên chỉ được làm việc trong mạng quán; middleware xác thực và Model đăng nhập dùng hàm này.
// =============================================================================
import ipaddr from 'ipaddr.js';
import { env } from '../config/env.js';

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
