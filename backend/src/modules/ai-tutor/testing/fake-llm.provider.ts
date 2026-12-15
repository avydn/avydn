import { AiTutorDomainError } from '../domain/ai-tutor.errors';
import type {
  LlmCompletionInput,
  LlmProvider,
  LlmStreamOptions,
  LlmTurnResult,
} from '../infrastructure/llm/llm.provider';

export class FakeLlmProvider implements LlmProvider {
  replies: string[] = ['پاسخ آزمایشی سقراطی'];
  chunks: string[] | null = null;
  failWith: Error | null = null;
  afterFirstChunk: (() => void) | null = null;
  calls: LlmCompletionInput[] = [];
  turns: LlmTurnResult[] = [];

  queueTurn(turn: Partial<LlmTurnResult>): this {
    this.turns.push({
      content: turn.content ?? null,
      toolCalls: turn.toolCalls ?? [],
    });
    return this;
  }

  complete(input: LlmCompletionInput): Promise<string> {
    return collectStream(this.stream(input));
  }

  async completeWithTools(input: LlmCompletionInput): Promise<LlmTurnResult> {
    await Promise.resolve();
    this.calls.push(input);
    if (this.failWith) throw this.failWith;
    const scripted = this.turns.shift();
    if (scripted) return scripted;
    const content = this.replies.shift() ?? 'پاسخ آزمایشی سقراطی';
    return { content, toolCalls: [] };
  }

  async *stream(
    input: LlmCompletionInput,
    options?: LlmStreamOptions,
  ): AsyncIterable<string> {
    await Promise.resolve();
    this.calls.push(input);
    if (this.failWith) {
      throw this.failWith;
    }
    const text = this.replies.shift() ?? 'پاسخ آزمایشی سقراطی';
    const parts = this.chunks ?? [text];
    for (const part of parts) {
      if (options?.signal?.aborted) return;
      yield part;
      const hook = this.afterFirstChunk;
      this.afterFirstChunk = null;
      hook?.();
    }
  }
}

async function collectStream(stream: AsyncIterable<string>): Promise<string> {
  const chunks: string[] = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  const content = chunks.join('').trim();
  if (!content) {
    throw new AiTutorDomainError(
      'LLM_UNAVAILABLE',
      'دریافت پاسخ از معلم هوشمند ناموفق بود. لطفاً دوباره تلاش کنید.',
    );
  }
  return content;
}

export function unavailableLlmError(): AiTutorDomainError {
  return new AiTutorDomainError(
    'LLM_UNAVAILABLE',
    'سرویس معلم هوشمند پیکربندی نشده است. لطفاً بعداً تلاش کنید.',
  );
}
