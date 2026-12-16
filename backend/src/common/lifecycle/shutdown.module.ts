import { Global, Module } from '@nestjs/common';
import { ShutdownSignalService } from './shutdown-signal.service';

/**
 * Global so any module's controllers/providers can combine their own abort
 * signal with the process-wide shutdown signal (#25) without import cycles.
 */
@Global()
@Module({
  providers: [ShutdownSignalService],
  exports: [ShutdownSignalService],
})
export class ShutdownModule {}
