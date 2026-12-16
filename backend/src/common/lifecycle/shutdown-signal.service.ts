import {
  BeforeApplicationShutdown,
  Injectable,
  Logger,
  ShutdownSignal,
} from '@nestjs/common';

/**
 * Shared abort signal for work that must stop when the process drains (#25).
 *
 * Nest runs `beforeApplicationShutdown` after module-destroy hooks but
 * before it closes the HTTP server, so aborting here lets long-lived
 * streams (chat SSE) end promptly instead of holding the drain open until
 * Docker's `stop_grace_period` SIGKILL. Providers that own disconnectable
 * resources (Prisma, Redis) disconnect later, in `onApplicationShutdown`,
 * so in-flight requests keep working while the server drains.
 */
@Injectable()
export class ShutdownSignalService implements BeforeApplicationShutdown {
  private readonly logger = new Logger(ShutdownSignalService.name);
  private readonly controller = new AbortController();

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  beforeApplicationShutdown(signal?: ShutdownSignal): void {
    if (this.controller.signal.aborted) {
      return;
    }
    this.logger.log(
      `Graceful shutdown (${signal ?? 'app close'}): aborting in-flight streams, draining requests`,
    );
    this.controller.abort();
  }
}
