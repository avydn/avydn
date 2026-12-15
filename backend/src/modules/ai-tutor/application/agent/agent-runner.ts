import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { KnowledgeDomainError } from '../../../knowledge/domain/knowledge.errors';
import { AiTutorDomainError } from '../../domain/ai-tutor.errors';
import type {
  LlmChatMessage,
  LlmCompletionInput,
  LlmProvider,
  LlmToolDefinition,
} from '../../infrastructure/llm/llm.provider';
import { LLM_PROVIDER } from '../../infrastructure/llm/llm.provider';

export type AgentMode = 'tutor' | 'planner';

export type AgentContext = {
  userId: string;
  mode: AgentMode;
  grade: number | null;
  track: string | null;
  subjects: string[];
  now?: Date;
};

export type Citation = {
  documentId: string;
  title: string;
  page: number | null;
  score: number;
};

export type AgentToolResult = {
  content: string;
  citations?: Citation[];
  meta?: Record<string, unknown>;
};

export type AgentTool = {
  name: string;
  description: string;
  schema: z.ZodTypeAny;
  run(args: unknown, ctx: AgentContext): Promise<AgentToolResult>;
};

export type AgentRunResult = {
  text: string;
  citations: Citation[];
  steps: number;
  tools: string[];
  model: string;
  latencyMs: number;
};

export type AgentRunInput = {
  mode: AgentMode;
  context: AgentContext;
  systemPrompt: string;
  messages: LlmChatMessage[];
  tools?: AgentTool[];
  responseFormat?: { type: 'json_object' };
  emit?: (event: AgentToolEvent) => void | Promise<void>;
};

export type AgentToolEvent = {
  event: 'tool';
  data: { name: string; status: 'start' | 'done' };
};

interface ToolDeps {
  llm: LlmProvider;
  config: ConfigService;
}

@Injectable()
export class AgentRunner {
  private readonly logger = new Logger(AgentRunner.name);

  constructor(
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
    private readonly config: ConfigService,
  ) {}

  async run(input: AgentRunInput): Promise<AgentRunResult> {
    const startedAt = Date.now();
    const maxSteps = this.config.get<number>('app.agent.maxSteps') ?? 4;
    const timeoutMs = this.config.get<number>('app.agent.timeoutMs') ?? 30_000;
    const model = this.config.get<string>('app.llm.model') ?? 'gpt-4o-mini';
    const tools = input.tools ?? [];
    const allowlist = new Map(tools.map((tool) => [tool.name, tool]));
    const toolDefinitions: LlmToolDefinition[] = tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      parameters: z.toJSONSchema(tool.schema),
    }));

    const messages: LlmChatMessage[] = [
      { role: 'system', content: input.systemPrompt },
      ...input.messages,
    ];
    const citations: Citation[] = [];
    const usedTools: string[] = [];
    let lastContent = '';
    let steps = 0;

    for (let step = 0; step < maxSteps; step += 1) {
      if (Date.now() - startedAt > timeoutMs) break;
      steps = step + 1;
      const turn = await this.completeWithFallback({
        messages,
        tools: toolDefinitions,
        toolChoice: 'auto',
        responseFormat: input.responseFormat,
      });
      if (turn.content) lastContent = turn.content;
      if (turn.toolCalls.length === 0) {
        return this.finish({
          text: turn.content ?? lastContent,
          citations,
          steps,
          tools: usedTools,
          model,
          latencyMs: Date.now() - startedAt,
        });
      }

      for (const call of turn.toolCalls) {
        messages.push({
          role: 'assistant',
          content: null,
          toolCalls: [call],
        });
        const tool = allowlist.get(call.name);
        if (!tool) {
          messages.push(
            this.toolMessage(call.id, call.name, this.unknownTool()),
          );
          continue;
        }
        const toolStarted = Date.now();
        await input.emit?.({
          event: 'tool',
          data: { name: call.name, status: 'start' },
        });
        let result: AgentToolResult;
        try {
          const raw: unknown = JSON.parse(call.arguments || '{}');
          const args = tool.schema.parse(raw);
          result = await tool.run(args, input.context);
          await input.emit?.({
            event: 'tool',
            data: { name: call.name, status: 'done' },
          });
        } catch (error) {
          result = { content: this.toolError(error) };
        }
        this.logger.debug(
          JSON.stringify({
            tool: call.name,
            ok: !result.content.startsWith('خطا'),
            ms: Date.now() - toolStarted,
          }),
        );
        usedTools.push(call.name);
        citations.push(...(result.citations ?? []));
        messages.push(this.toolMessage(call.id, call.name, result.content));
        if (result.meta?.terminal === true) {
          return this.finish({
            text: result.content,
            citations: dedupe(citations),
            steps,
            tools: usedTools,
            model,
            latencyMs: Date.now() - startedAt,
          });
        }
      }
    }

    // Budget exhausted: ask for the best final answer without tools.
    try {
      const final = await this.llm.completeWithTools({
        messages: [
          ...messages,
          {
            role: 'user',
            content: 'با اطلاعات موجود، پاسخ نهایی کوتاه خود را بده.',
          },
        ],
      });
      lastContent = final.content ?? lastContent;
    } catch {
      // Keep the best effort; never fail the whole tutor turn here.
    }
    return this.finish({
      text: lastContent,
      citations: dedupe(citations),
      steps,
      tools: usedTools,
      model,
      latencyMs: Date.now() - startedAt,
    });
  }

  private async completeWithFallback(input: LlmCompletionInput) {
    try {
      return await this.llm.completeWithTools(input);
    } catch (error) {
      if (error instanceof AiTutorDomainError && error.code === 'DAILY_LIMIT') {
        throw error;
      }
      // Older providers may reject the tools parameter; retry once without it.
      try {
        return await this.llm.completeWithTools({
          messages: input.messages,
          responseFormat: input.responseFormat,
        });
      } catch {
        throw error;
      }
    }
  }

  private toolMessage(
    toolCallId: string,
    name: string,
    content: string,
  ): LlmChatMessage {
    return { role: 'tool', toolCallId, name, content };
  }

  private unknownTool(): string {
    return 'خطا: ابزار درخواست‌شده مجاز نیست.';
  }

  private toolError(error: unknown): string {
    if (
      error instanceof AiTutorDomainError ||
      error instanceof KnowledgeDomainError
    ) {
      return `خطا: ${error.code}`;
    }
    if (error instanceof z.ZodError) return 'خطا: آرگومان ابزار نامعتبر است.';
    return 'خطا: ابزار نتوانست اجرا شود.';
  }

  private finish(
    result: Omit<AgentRunResult, 'citations'> & { citations: Citation[] },
  ): AgentRunResult {
    return result;
  }
}

function dedupe(citations: Citation[]): Citation[] {
  const seen = new Set<string>();
  return citations.filter((citation) => {
    const key = `${citation.documentId}:${citation.page ?? '-'}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Standalone runner helper for unit tests with injected dependencies. */
export function createAgentRunner(deps: ToolDeps): AgentRunner {
  return new AgentRunner(deps.llm, deps.config);
}
