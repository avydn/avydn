import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { BillingFacade } from '../../billing/application/billing.facade';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { AiTutorDomainError } from '../domain/ai-tutor.errors';
import {
  buildSocraticSystemPrompt,
  toLlmHistory,
} from '../domain/prompt-policy';
import { tehranDayDate } from '../domain/quota-day';
import { isSubjectId } from '../domain/subjects';
import {
  defaultConversationTitle,
  titleFromMessage,
  welcomeMessageContent,
} from '../domain/welcome-message';
import {
  LLM_PROVIDER,
  type LlmProvider,
} from '../infrastructure/llm/llm.provider';
import {
  CONVERSATION_REPOSITORY,
  assertQuotaAvailable,
  type ConversationRecord,
  type ConversationRepository,
  type QuotaConsumeInput,
} from '../infrastructure/persistence/conversation.repository';
import { newId, toMessageInput } from './ids';
import { assertStudent } from './student-access';

const MAX_MESSAGE_LENGTH = 8000;

@Injectable()
export class CreateConversationUseCase {
  constructor(
    @Inject(CONVERSATION_REPOSITORY)
    private readonly conversations: ConversationRepository,
    @Inject(LLM_PROVIDER)
    private readonly llm: LlmProvider,
    private readonly profiles: ProfileFacade,
    private readonly billing: BillingFacade,
  ) {}

  async execute(
    authUser: AuthUser,
    input: { subject: string; firstMessage?: string },
  ): Promise<ConversationRecord> {
    assertStudent(authUser);
    if (!isSubjectId(input.subject)) {
      throw new AiTutorDomainError('VALIDATION', 'درس معتبر انتخاب کنید.');
    }

    const profile = await this.profiles.getProfile(authUser);

    const first = input.firstMessage?.trim() ?? '';
    if (first.length > MAX_MESSAGE_LENGTH) {
      throw new AiTutorDomainError('VALIDATION', 'پیام بیش از حد طولانی است.');
    }

    const now = new Date();
    const welcome = toMessageInput(
      'assistant',
      welcomeMessageContent(input.subject),
      now,
    );
    const messages = [welcome];
    let title = defaultConversationTitle(input.subject);
    let quota: QuotaConsumeInput | undefined;

    if (first) {
      const usage = await this.conversations.getUsage(
        authUser.id,
        tehranDayDate(now),
      );
      const entitlement = await this.billing.getEntitlement(authUser.id);
      const canUpgrade = entitlement.status !== 'active';
      const limit = entitlement.dailyQuestionLimit;
      assertQuotaAvailable({ ...usage, limit }, canUpgrade);

      const userMessage = toMessageInput('user', first, new Date());
      const assistantContent = await this.llm.complete({
        messages: [
          {
            role: 'system',
            content: buildSocraticSystemPrompt({
              subject: input.subject,
              grade: profile.student?.grade ?? null,
              track: profile.student?.track ?? null,
            }),
          },
          ...toLlmHistory([
            { role: welcome.role, content: welcome.content },
            { role: 'user', content: first },
          ]),
        ],
      });

      messages.push(userMessage);
      messages.push(toMessageInput('assistant', assistantContent, new Date()));
      title = titleFromMessage(first, input.subject);
      quota = {
        userId: authUser.id,
        day: tehranDayDate(now),
        limit,
        canUpgrade,
      };
    }

    const createdAt = now;
    const lastMessageAt = messages[messages.length - 1]?.createdAt ?? now;

    return this.conversations.create({
      id: newId(),
      studentId: authUser.id,
      subject: input.subject,
      title,
      createdAt,
      lastMessageAt,
      messages,
      quota,
    });
  }
}
