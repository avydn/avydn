import { ShutdownSignal } from '@nestjs/common';
import { ShutdownSignalService } from './shutdown-signal.service';

describe('ShutdownSignalService (#25)', () => {
  it('starts un-aborted and exposes one stable signal', () => {
    const service = new ShutdownSignalService();
    expect(service.signal.aborted).toBe(false);
    expect(service.signal).toBe(service.signal);
  });

  it('aborts the signal on beforeApplicationShutdown', () => {
    const service = new ShutdownSignalService();
    service.beforeApplicationShutdown(ShutdownSignal.SIGTERM);
    expect(service.signal.aborted).toBe(true);
  });

  it('is idempotent across repeated shutdowns (app.close after SIGTERM)', () => {
    const service = new ShutdownSignalService();
    service.beforeApplicationShutdown(ShutdownSignal.SIGINT);
    expect(() =>
      service.beforeApplicationShutdown(ShutdownSignal.SIGTERM),
    ).not.toThrow();
    expect(service.signal.aborted).toBe(true);
  });
});
