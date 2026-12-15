import { ThrottlerBehindProxyGuard } from './throttler-behind-proxy.guard';

type TrackerFn = (req: Record<string, unknown>) => Promise<string>;

function tracker(): TrackerFn {
  // Bypass the ThrottlerGuard constructor (options/storage/reflector are
  // unused by getTracker) and call the protected method directly.
  const guard = Object.create(
    ThrottlerBehindProxyGuard.prototype,
  ) as ThrottlerBehindProxyGuard;
  return (guard as unknown as { getTracker: TrackerFn }).getTracker.bind(guard);
}

// Fastify/@fastify/proxy-addr ordering (verified against the installed
// @fastify/forwarded parser): ips = [socketAddr, rightmostXFF, ..., leftmostXFF].
// The leftmost XFF entry is client-controlled and must never be the tracker.
describe('ThrottlerBehindProxyGuard.getTracker', () => {
  const getTracker = tracker();

  it('uses the rightmost X-Forwarded-For entry for a multi-value header', async () => {
    await expect(
      getTracker({
        ips: ['172.18.0.5', '203.0.113.7', '198.51.100.3', '1.2.3.4'],
        ip: '1.2.3.4',
      }),
    ).resolves.toBe('203.0.113.7');
  });

  it('ignores a forged leftmost X-Forwarded-For entry (#14)', async () => {
    const forged = await getTracker({
      ips: ['172.18.0.5', '203.0.113.7', '9.9.9.9'],
      ip: '9.9.9.9',
    });
    const otherForged = await getTracker({
      ips: ['172.18.0.5', '203.0.113.7', '8.8.8.8'],
      ip: '8.8.8.8',
    });
    expect(forged).toBe('203.0.113.7');
    expect(otherForged).toBe(forged);
  });

  it('uses the single X-Forwarded-For entry behind the normalizing nginx', async () => {
    await expect(
      getTracker({ ips: ['172.18.0.5', '203.0.113.7'], ip: '203.0.113.7' }),
    ).resolves.toBe('203.0.113.7');
  });

  it('falls back to the socket address when there is no X-Forwarded-For', async () => {
    await expect(
      getTracker({ ips: ['203.0.113.10'], ip: '203.0.113.10' }),
    ).resolves.toBe('203.0.113.10');
  });

  it('falls back to req.ip when ips is missing or empty', async () => {
    await expect(getTracker({ ip: '203.0.113.11' })).resolves.toBe(
      '203.0.113.11',
    );
    await expect(getTracker({ ips: [], ip: '203.0.113.11' })).resolves.toBe(
      '203.0.113.11',
    );
  });

  it('returns "unknown" when no address information is available', async () => {
    await expect(getTracker({})).resolves.toBe('unknown');
    await expect(getTracker({ ips: [''], ip: '' })).resolves.toBe('unknown');
  });
});
