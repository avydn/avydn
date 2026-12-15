import { Module } from '@nestjs/common';
import { AuthGuard } from '../../common/auth';
import { ProfileModule } from '../profile/profile.module';
import { MessagingFacade } from './application/messaging.facade';
import { DemoAutoresponder } from './application/demo-autoresponder';
import {
  GetOrCreateSupportThreadUseCase,
  ListMessagesUseCase,
  ListThreadsUseCase,
  MarkReadUseCase,
  MessagingUnreadUseCase,
  SendMessageUseCase,
  SimulateReplyUseCase,
} from './application/messaging.use-cases';
import { MESSAGING_REPOSITORY } from './infrastructure/persistence/messaging.repository';
import { PrismaMessagingRepository } from './infrastructure/persistence/prisma-messaging.repository';
import { SupportAccountResolver } from './infrastructure/support-account';
import { MessagingController } from './messaging.controller';

@Module({
  imports: [ProfileModule],
  controllers: [MessagingController],
  providers: [
    AuthGuard,
    {
      provide: MESSAGING_REPOSITORY,
      useClass: PrismaMessagingRepository,
    },
    SupportAccountResolver,
    DemoAutoresponder,
    GetOrCreateSupportThreadUseCase,
    ListThreadsUseCase,
    ListMessagesUseCase,
    SendMessageUseCase,
    MarkReadUseCase,
    SimulateReplyUseCase,
    MessagingUnreadUseCase,
    MessagingFacade,
  ],
  exports: [MessagingFacade],
})
export class MessagingModule {}
