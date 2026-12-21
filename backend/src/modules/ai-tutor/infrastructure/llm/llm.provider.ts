export type LlmToolDefinition = {
  name: string;
  description: string;
  /** JSON Schema for the tool arguments. */
  parameters: Record<string, unknown>;
};

export type LlmToolCall = { id: string; name: string; arguments: string };

export type LlmChatMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  toolCalls?: LlmToolCall[];
  toolCallId?: string;
  name?: string;
};

export type LlmCompletionInput = {
  messages: LlmChatMessage[];
  tools?: LlmToolDefinition[];
  toolChoice?: 'auto' | 'none';
  responseFormat?: { type: 'json_object' };
  /** Aborts the in-flight provider request (client disconnect/shutdown). */
  signal?: AbortSignal;
};

export type LlmTurnResult = {
  content: string | null;
  toolCalls: LlmToolCall[];
};

export type LlmStreamOptions = {
  signal?: AbortSignal;
};

export const LLM_PROVIDER = Symbol('LLM_PROVIDER');

export interface LlmProvider {
  complete(input: LlmCompletionInput): Promise<string>;
  stream(
    input: LlmCompletionInput,
    options?: LlmStreamOptions,
  ): AsyncIterable<string>;
  completeWithTools(input: LlmCompletionInput): Promise<LlmTurnResult>;
}
