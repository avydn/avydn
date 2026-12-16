import {
  Injectable,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma-client/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnApplicationShutdown
{
  constructor(configService: ConfigService) {
    const connectionString =
      configService.getOrThrow<string>('app.databaseUrl');
    const adapter = new PrismaPg({ connectionString });
    super({ adapter });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  // Disconnect in the shutdown phase, NOT onModuleDestroy (#25): Nest's
  // close order is destroy hooks -> before-shutdown -> HTTP dispose ->
  // shutdown hooks, so disconnecting here keeps Prisma usable while
  // in-flight requests drain. `app.close()` runs the same sequence.
  async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
  }
}
