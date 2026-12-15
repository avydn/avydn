import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Fastify behind Nginx (#14): pick a tracker the client cannot forge.
 *
 * Fastify/@fastify/proxy-addr fills `req.ips` as
 * `[socketAddr, rightmostXFF, ..., leftmostXFF]`, and (with
 * `trustProxy: true`) `req.ip` is the *leftmost* X-Forwarded-For entry —
 * the one value a client fully controls. The rightmost XFF entry is the
 * one appended by the proxy closest to this app, so it is the primary
 * tracker here; the primary fix is still the nginx boundary in
 * `nginx/default.conf`, which rewrites X-Forwarded-For to a single
 * normalized `$remote_addr` value. Fall back to `req.ip`/`'unknown'` so
 * a missing array never throws and local inject tests still track a host.
 */
@Injectable()
export class ThrottlerBehindProxyGuard extends ThrottlerGuard {
  protected getTracker(req: Record<string, unknown>): Promise<string> {
    const ips = req.ips;
    if (Array.isArray(ips)) {
      const candidate: unknown = ips.length > 1 ? ips[1] : ips[0];
      if (typeof candidate === 'string' && candidate.length > 0) {
        return Promise.resolve(candidate);
      }
    }
    if (typeof req.ip === 'string' && req.ip.length > 0) {
      return Promise.resolve(req.ip);
    }
    return Promise.resolve('unknown');
  }
}
