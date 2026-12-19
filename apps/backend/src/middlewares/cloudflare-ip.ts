// =============================================================================
// MIDDLEWARE · Lấy IP thật của khách khi đứng sau proxy Cloudflare tin cậy
// -----------------------------------------------------------------------------
// Luồng: IP kết nối có thuộc dải Cloudflare đã khai báo? -> đọc header CF-Connecting-IP
// -> cập nhật req.ip hoặc từ chối yêu cầu.
// =============================================================================
import type { RequestHandler } from 'express';
import ipaddr from 'ipaddr.js';
import { isIP } from 'node:net';
import { ApiError } from '../utils/errors.js';

export function cloudflareClientIp(trustedPeers: string[]): RequestHandler {
  const ranges = trustedPeers.map((peer) => {
    if (!peer.includes('/') && !isIP(peer))
      throw new Error('CLOUDFLARE_TRUSTED_PROXIES requires IP addresses or CIDRs');
    const [address, prefix] = ipaddr.parseCIDR(
      peer.includes('/') ? peer : peer + (isIP(peer) === 4 ? '/32' : '/128'),
    );
    if (
      prefix === 0 ||
      (address.kind() === 'ipv6' && (address as ipaddr.IPv6).isIPv4MappedAddress())
    )
      throw new Error('Use explicit, native IP ranges in CLOUDFLARE_TRUSTED_PROXIES');
    return [address, prefix] as const;
  });

  return (req, _res, next) => {
    const remote = req.socket.remoteAddress;
    const peer = remote && isIP(remote) ? ipaddr.process(remote) : undefined;
    if (
      !peer ||
      !ranges.some(([network, bits]) => peer.kind() === network.kind() && peer.match(network, bits))
    )
      return next(
        new ApiError(
          403,
          'UNTRUSTED_PROXY',
          'Request must arrive through a trusted Cloudflare proxy',
        ),
      );

    const visitor = req.get('CF-Connecting-IP');
    if (!visitor || !isIP(visitor) || visitor.includes('%'))
      return next(
        new ApiError(400, 'INVALID_CLIENT_IP', 'Missing or invalid Cloudflare visitor IP'),
      );

    // Authentication, Turnstile and rate limiting all consume the same verified address.
    Object.defineProperty(req, 'ip', { value: ipaddr.process(visitor).toString() });
    next();
  };
}
