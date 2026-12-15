import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DEMO_REPLIES,
  DEMO_REPLY_DELAY_MS,
  MAX_DEMO_REPLIES,
} from '../domain/thread';
import { MESSAGING_REPOSITORY } from '../infrastructure/persistence/messaging.repository';
import type { MessagingRepository } from '../infrastructure/persistence/messaging.repository';

/** Never runs in production; no user content is logged. */
@Injectable()
export class DemoAutoresponder {
  constructor(
    @Inject(MESSAGING_REPOSITORY)
    private readonly repository: MessagingRepository,
    private readonly config: ConfigService,
  ) {}

  async maybeReply(
    threadId: string,
    supportUserId: string,
    now = new Date(),
  ): Promise<void> {
    if (this.config.get<string>('app.nodeEnv') === 'production') return;
    if (!this.config.get<boolean>('app.messaging.demoAutoreply')) return;
    const replies = await this.repository.listMessages(threadId, null, 50);
    const existing = replies.filter(
      (message) => message.senderId === supportUserId,
    ).length;
    const content =
      DEMO_REPLIES[Math.min(existing, DEMO_REPLIES.length - 1)] ??
      DEMO_REPLIES[0];
    try {
      await this.repository.applyDemoReply({
        threadId,
        supportUserId,
        content,
        now,
        maxReplies: MAX_DEMO_REPLIES,
        minDelayMs: DEMO_REPLY_DELAY_MS,
      });
    } catch {
      // The user's message is already persisted; never fail the request here.
    }
  }
}
