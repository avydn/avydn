import { Inject, Injectable, Optional } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ConfigService } from '@nestjs/config';
import { BillingFacade } from '../../billing/application/billing.facade';
import { MediaFacade } from '../../media/application/media.facade';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { AgentRunner, type Citation } from './agent/agent-runner';
import { TUTOR_TOOLS } from './agent/tutor-tools';
import type { AgentTool } from './agent/agent-runner';
import {
  AiTutorDomainError,
  type AiTutorErrorCode,
} from '../domain/ai-tutor.errors';
import {
  buildSocraticSystemPrompt,
  toLlmHistory,
} from '../domain/prompt-policy';
import { tehranDayDate } from '../domain/quota-day';
import { titleFromMessage } from '../domain/welcome-message';
import {
  LLM_PROVIDER,
  type LlmProvider,
} from '../infrastructure/llm/llm.provider';
import {
  OCR_PROVIDER,
  type OcrProvider,
} from '../infrastructure/ocr/ocr.provider';
import {
  OCR_QUEUE_PORT,
  type OcrQueuePort,
} from '../infrastructure/ocr/ocr-queue';
import {
  CONVERSATION_REPOSITORY,
  assertQuotaAvailable,
  type ConversationRecord,
  type ConversationRepository,
  type MessageAttachmentRecord,
} from '../infrastructure/persistence/conversation.repository';
import { toMessageInput } from './ids';
import { hydrateConversationMedia } from './hydrate-media';
import { assertStudent } from './student-access';

const MAX_MESSAGE_LENGTH = 8000;
const OCR_FAILED_MESSAGE =
  'متن عکس خوانده نشد. اگر می‌توانی صورت مسئله را بنویس؛ گفتگو ادامه دارد.';
const OCR_PENDING_MESSAGE =
  'متن عکس هنوز در صف خواندن است؛ پاسخ بر اساس توضیحات تو ادامه پیدا می‌کند.';

const TUTOR_ERROR_CODES: AiTutorErrorCode[] = [
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'VALIDATION',
  'EMPTY',
  'DAILY_LIMIT',
  'LLM_UNAVAILABLE',
  'STORAGE_UNAVAILABLE',
];

function isTutorErrorCode(value: string): value is AiTutorErrorCode {
  return TUTOR_ERROR_CODES.includes(value as AiTutorErrorCode);
}

export type SendMessageInput = {
  conversationId: string;
  content?: string;
  attachmentIds?: string[];
};

export type TutorStreamEvent =
  | {
      event: 'ocr';
      data: { status: 'ok' | 'failed' | 'pending'; message: string };
    }
  | { event: 'tool'; data: { name: string; status: 'start' | 'done' } }
  | { event: 'citations'; data: { items: Citation[] } }
  | { event: 'token'; data: { text: string } }
  | { event: 'done'; data: ConversationRecord }
  | { event: 'error'; data: { code: string; message: string } };

@Injectable()
export class SendMessageUseCase {
  constructor(
    @Inject(CONVERSATION_REPOSITORY)
    private readonly conversations: ConversationRepository,
    @Inject(LLM_PROVIDER)
    private readonly llm: LlmProvider,
    private readonly profiles: ProfileFacade,
    private readonly billing: BillingFacade,
    private readonly media: MediaFacade,
    @Inject(OCR_PROVIDER)
    private readonly ocr: OcrProvider,
    @Optional() private readonly agent?: AgentRunner,
    @Optional() @Inject(TUTOR_TOOLS) private readonly tools?: AgentTool[],
    @Optional() private readonly config?: ConfigService,
    @Optional()
    @Inject(OCR_QUEUE_PORT)
    private readonly ocrQueue?: OcrQueuePort,
  ) {}

  async execute(
    authUser: AuthUser,
    input: SendMessageInput,
  ): Promise<ConversationRecord> {
    let result: ConversationRecord | null = null;
    await this.executeStream(authUser, input, {
      emit: (event) => {
        if (event.event === 'done') result = event.data;
        if (event.event === 'error') {
          throw new AiTutorDomainError(
            isTutorErrorCode(event.data.code)
              ? event.data.code
              : 'LLM_UNAVAILABLE',
            event.data.message,
          );
        }
      },
    });
    if (!result) {
      throw new AiTutorDomainError(
        'LLM_UNAVAILABLE',
        'دریافت پاسخ از معلم هوشمند ناموفق بود. لطفاً دوباره تلاش کنید.',
      );
    }
    return result;
  }

  async executeStream(
    authUser: AuthUser,
    input: SendMessageInput,
    options: {
      emit: (event: TutorStreamEvent) => void | Promise<void>;
      signal?: AbortSignal;
    },
  ): Promise<void> {
    assertStudent(authUser);

    const content = (input.content ?? '').trim();
    if (content.length > MAX_MESSAGE_LENGTH) {
      throw new AiTutorDomainError('VALIDATION', 'پیام بیش از حد طولانی است.');
    }

    const conversation = await this.conversations.findByIdForStudent(
      input.conversationId,
      authUser.id,
    );
    if (!conversation) {
      throw new AiTutorDomainError('NOT_FOUND', 'گفتگو پیدا نشد.');
    }

    const attachmentIds = [...new Set(input.attachmentIds ?? [])];
    const attachments = await this.loadAttachments(
      authUser.id,
      conversation.id,
      attachmentIds,
    );
    if (!content && attachments.length === 0) {
      throw new AiTutorDomainError('EMPTY', 'پیام خالی ارسال نکنید.');
    }

    const now = new Date();
    const usage = await this.conversations.getUsage(
      authUser.id,
      tehranDayDate(now),
    );
    const entitlement = await this.billing.getEntitlement(authUser.id);
    const canUpgrade = entitlement.status !== 'active';
    const limit = entitlement.dailyQuestionLimit;
    assertQuotaAvailable({ ...usage, limit }, canUpgrade);

    const recognized = await this.recognizeAttachments(
      authUser.id,
      attachments,
      options.emit,
    );
    const ocrText =
      recognized.find((item) => item.ocrStatus === 'ok' && item.ocrText)
        ?.ocrText ?? null;

    const profile = await this.profiles.getProfile(authUser);
    const history = toLlmHistory([
      ...conversation.messages.map((message) => ({
        role: message.role,
        content: message.content,
        ocrText:
          message.attachments.find(
            (item) => item.ocrStatus === 'ok' && item.ocrText,
          )?.ocrText ?? null,
      })),
      { role: 'user' as const, content, ocrText },
    ]);

    const tokens: string[] = [];
    let sawToken = false;
    const quota = {
      userId: authUser.id,
      day: tehranDayDate(now),
      limit,
      canUpgrade,
    };

    let metaJson: unknown;
    const persist = async (assistantContent: string) => {
      const lastMessageAt = new Date();
      const userCount = conversation.messages.filter(
        (message) => message.role === 'user',
      ).length;
      const title =
        userCount === 0
          ? titleFromMessage(content || 'عکس تکلیف', conversation.subject)
          : conversation.title;
      return this.conversations.appendTurn({
        conversationId: conversation.id,
        title,
        lastMessageAt,
        messages: [
          toMessageInput('user', content, now),
          toMessageInput(
            'assistant',
            assistantContent,
            lastMessageAt,
            metaJson,
          ),
        ],
        quota,
        linkAttachmentIds: attachments.map((item) => item.id),
      });
    };

    const systemPrompt = buildSocraticSystemPrompt({
      subject: conversation.subject,
      grade: profile.student?.grade ?? null,
      track: profile.student?.track ?? null,
    });
    const emitTokens = async (texts: AsyncIterable<string> | string[]) => {
      for await (const token of texts) {
        if (options.signal?.aborted) break;
        sawToken = true;
        tokens.push(token);
        await options.emit({ event: 'token', data: { text: token } });
      }
    };

    const agentEnabled =
      (this.config?.get<boolean>('app.rag.enabled') ?? true) &&
      this.agent != null;
    let usedAgent = false;
    if (agentEnabled && this.agent) {
      try {
        const result = await this.agent.run({
          mode: 'tutor',
          context: {
            userId: authUser.id,
            mode: 'tutor',
            grade: profile.student?.grade ?? null,
            track: profile.student?.track ?? null,
            subjects: [conversation.subject],
          },
          systemPrompt,
          messages: history,
          tools: this.tools ?? [],
          emit: (event) => options.emit(event),
          signal: options.signal,
        });
        if (options.signal?.aborted) return;
        usedAgent = true;
        metaJson = {
          citations: result.citations,
          agent: {
            model: result.model,
            steps: result.steps,
            tools: result.tools,
            latencyMs: result.latencyMs,
          },
        };
        if (result.citations.length > 0) {
          await options.emit({
            event: 'citations',
            data: { items: result.citations },
          });
        }
        await emitTokens(splitForStream(result.text));
      } catch {
        // An aborted turn must not fall back into another LLM call.
        if (options.signal?.aborted) return;
        // Any agent failure falls back to the legacy single-shot stream.
        usedAgent = false;
        metaJson = undefined;
      }
    }

    if (!usedAgent) {
      try {
        await emitTokens(
          this.llm.stream(
            {
              messages: [{ role: 'system', content: systemPrompt }, ...history],
            },
            { signal: options.signal },
          ),
        );
      } catch (error) {
        if (sawToken) {
          const saved = await persist(tokens.join(''));
          await options.emit({
            event: 'done',
            data: await hydrateConversationMedia(this.media, saved),
          });
          return;
        }
        if (error instanceof AiTutorDomainError) {
          await options.emit({
            event: 'error',
            data: { code: error.code, message: error.message },
          });
          return;
        }
        throw error;
      }
    }

    if (!sawToken) {
      if (options.signal?.aborted) return;
      await options.emit({
        event: 'error',
        data: {
          code: 'LLM_UNAVAILABLE',
          message:
            'دریافت پاسخ از معلم هوشمند ناموفق بود. لطفاً دوباره تلاش کنید.',
        },
      });
      return;
    }

    const saved = await persist(tokens.join(''));
    await options.emit({
      event: 'done',
      data: await hydrateConversationMedia(this.media, saved),
    });
  }

  private async loadAttachments(
    studentId: string,
    conversationId: string,
    ids: string[],
  ): Promise<MessageAttachmentRecord[]> {
    if (ids.length === 0) return [];
    const loaded: MessageAttachmentRecord[] = [];
    for (const id of ids) {
      const row = await this.conversations.findAttachmentForStudent(
        id,
        studentId,
      );
      if (!row || row.conversationId !== conversationId || row.messageId) {
        throw new AiTutorDomainError('VALIDATION', 'پیوست نامعتبر است.');
      }
      loaded.push(row);
    }
    return loaded;
  }

  private async recognizeAttachments(
    userId: string,
    attachments: MessageAttachmentRecord[],
    emit: (event: TutorStreamEvent) => void | Promise<void>,
  ): Promise<MessageAttachmentRecord[]> {
    const next: MessageAttachmentRecord[] = [];
    for (const attachment of attachments) {
      if (attachment.ocrStatus === 'ok' && attachment.ocrText) {
        next.push(attachment);
        await emit({
          event: 'ocr',
          data: { status: 'ok', message: 'متن عکس خوانده شد.' },
        });
        continue;
      }
      if (attachment.ocrStatus === 'failed') {
        next.push(attachment);
        await emit({
          event: 'ocr',
          data: { status: 'failed', message: OCR_FAILED_MESSAGE },
        });
        continue;
      }
      // Async OCR (#7): pending/processing attachments are NOT waited on
      // here. Re-enqueue (deduped by job id; recovers jobs lost while Redis
      // was down at upload) and continue with the student's own text.
      if (this.ocrQueue) {
        try {
          await this.ocrQueue.enqueue({
            attachmentId: attachment.id,
            conversationId: attachment.conversationId,
            userId,
          });
        } catch {
          // Queue unavailable: the row stays pending for a later retry.
        }
        next.push(attachment);
        await emit({
          event: 'ocr',
          data: { status: 'pending', message: OCR_PENDING_MESSAGE },
        });
        continue;
      }
      // No queue wired (direct unit-test instantiation only; the module
      // always provides BullMQ or the test fake): keep the legacy inline
      // recognition so those callers keep their previous behavior.
      try {
        const bytes = await this.media.getObject(attachment.objectKey);
        const result = await this.ocr.recognize({
          bytes,
          mime: attachment.mime,
        });
        const text = result.text.trim();
        if (!text) {
          throw new Error('empty ocr');
        }
        const updated = await this.conversations.updateAttachmentOcr({
          id: attachment.id,
          ocrText: text,
          ocrStatus: 'ok',
        });
        next.push(updated);
        await emit({
          event: 'ocr',
          data: { status: 'ok', message: 'متن عکس خوانده شد.' },
        });
      } catch {
        const updated = await this.conversations.updateAttachmentOcr({
          id: attachment.id,
          ocrText: null,
          ocrStatus: 'failed',
        });
        next.push(updated);
        await emit({
          event: 'ocr',
          data: { status: 'failed', message: OCR_FAILED_MESSAGE },
        });
      }
    }
    return next;
  }
}

/** Stream the final agent text in word/sentence-sized chunks for the UI. */
function splitForStream(text: string): string[] {
  if (!text) return [];
  return text
    .split(/\s+/u)
    .filter(Boolean)
    .map((part) => `${part} `);
}
