import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Fastify behind Nginx: trustProxy fills `req.ips`. Fall back to `req.ip`
 * so a missing array never throws and local inject tests still track a host.
 */
@Injectable()
export class ThrottlerBehindProxyGuard extends ThrottlerGuard {
  protected getTracker(req: Record<string, unknown>): Promise<string> {
    const ips = req.ips;
    if (Array.isArray(ips) && typeof ips[0] === 'string' && ips[0].length > 0) {
      return Promise.resolve(ips[0]);
    }
    if (typeof req.ip === 'string' && req.ip.length > 0) {
      return Promise.resolve(req.ip);
    }
    return Promise.resolve('unknown');
  }
}
