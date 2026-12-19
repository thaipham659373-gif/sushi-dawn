/**
 * GHI CHÚ ĐỌC MÃ — src/utils/network.ts
 * Vai trò: Kiểm tra IP có nằm trong mạng nhân viên được phép.
 * Luồng: Parse IPv4/IPv6 → chuẩn hóa IPv4-mapped → so với CIDR cấu hình → trả true/false.
 * Điểm đọc: staffNetwork.
 */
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
