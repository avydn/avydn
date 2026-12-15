/* eslint-disable @typescript-eslint/require-await */
import type { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { FakeLlmProvider } from '../../testing/fake-llm.provider';
import type {
  LlmCompletionInput,
  LlmProvider,
} from '../../infrastructure/llm/llm.provider';
import { AgentRunner, type AgentTool } from './agent-runner';

function configStub(overrides: Record<string, unknown> = {}): ConfigService {
  const values: Record<string, unknown> = {
    'app.agent.maxSteps': 4,
    'app.agent.timeoutMs': 30_000,
    'app.llm.model': 'fake-model',
    ...overrides,
  };
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

const context = {
  userId: 'student-1',
  mode: 'tutor' as const,
  grade: 10,
  track: null,
  subjects: ['math'],
};

const echoTool: AgentTool = {
  name: 'search_textbook',
  description: 'search',
  schema: z.object({ query: z.string().min(3) }),
  run: async (args) => ({
    content: `منبع: ${(args as { query: string }).query}`,
  }),
};

describe('AgentRunner', () => {
  it('returns a direct answer when the model does not call tools', async () => {
    const llm = new FakeLlmProvider();
    llm.queueTurn({ content: 'پاسخ نهایی' });
    const result = await new AgentRunner(llm, configStub()).run({
      mode: 'tutor',
      context,
      systemPrompt: 'system',
      messages: [{ role: 'user', content: 'سوال' }],
    });
    expect(result).toMatchObject({
      text: 'پاسخ نهایی',
      steps: 1,
      tools: [],
      model: 'fake-model',
    });
  });

  it('runs a tool then returns the final answer with citations', async () => {
    const llm = new FakeLlmProvider();
    llm.queueTurn({
      toolCalls: [
        {
          id: '1',
          name: 'search_textbook',
          arguments: '{"query":"مشتق"}',
        },
      ],
    });
    llm.queueTurn({ content: 'پاسخ مستند' });
    const tool = {
      ...echoTool,
      run: async () => ({
        content: 'متن کتاب',
        citations: [
          {
            documentId: 'doc-1',
            title: 'کتاب ریاضی',
            page: 4,
            score: 0.9,
          },
        ],
      }),
    };
    const events: string[] = [];
    const result = await new AgentRunner(llm, configStub()).run({
      mode: 'tutor',
      context,
      systemPrompt: 'system',
      messages: [{ role: 'user', content: 'سوال' }],
      tools: [tool],
      emit: (event) => {
        events.push(`${event.data.name}:${event.data.status}`);
      },
    });
    expect(result.text).toBe('پاسخ مستند');
    expect(result.tools).toEqual(['search_textbook']);
    expect(result.citations).toHaveLength(1);
    expect(events).toEqual(['search_textbook:start', 'search_textbook:done']);
  });

  it('never executes an unknown or invalid tool', async () => {
    const llm = new FakeLlmProvider();
    llm.queueTurn({
      toolCalls: [
        { id: '1', name: 'drop_table', arguments: '{}' },
        { id: '2', name: 'search_textbook', arguments: '{"query":"x"}' },
      ],
    });
    llm.queueTurn({ content: 'پاسخ' });
    let executed = 0;
    const result = await new AgentRunner(llm, configStub()).run({
      mode: 'tutor',
      context,
      systemPrompt: 'system',
      messages: [{ role: 'user', content: 'سوال' }],
      tools: [
        {
          ...echoTool,
          run: async () => {
            executed += 1;
            return { content: 'ok' };
          },
        },
      ],
    });
    expect(executed).toBe(0);
    expect(result.text).toBe('پاسخ');
    expect(result.tools).toEqual(['search_textbook']);
  });

  it('stops a terminal tool immediately', async () => {
    const llm = new FakeLlmProvider();
    llm.queueTurn({
      toolCalls: [
        {
          id: '1',
          name: 'create_study_plan_draft',
          arguments: '{"title":"x"}',
        },
      ],
    });
    const result = await new AgentRunner(llm, configStub()).run({
      mode: 'planner',
      context: { ...context, mode: 'planner' },
      systemPrompt: 'system',
      messages: [],
      responseFormat: { type: 'json_object' },
      tools: [
        {
          name: 'create_study_plan_draft',
          description: 'terminal',
          schema: z.object({ title: z.string() }),
          run: async (args) => ({
            content: JSON.stringify(args),
            meta: { terminal: true },
          }),
        },
      ],
    });
    expect(result.text).toBe('{"title":"x"}');
    expect(result.steps).toBe(1);
    expect(llm.calls).toHaveLength(1);
    expect(llm.calls[0]?.responseFormat).toEqual({ type: 'json_object' });
  });

  it('respects the step budget and asks for a final answer', async () => {
    const llm = new FakeLlmProvider();
    for (let i = 0; i < 2; i += 1) {
      llm.queueTurn({
        toolCalls: [
          {
            id: `${i}`,
            name: 'search_textbook',
            arguments: '{"query":"مشتق"}',
          },
        ],
      });
    }
    llm.queueTurn({ content: 'جمع بندی' });
    const result = await new AgentRunner(
      llm,
      configStub({ 'app.agent.maxSteps': 2 }),
    ).run({
      mode: 'tutor',
      context,
      systemPrompt: 'system',
      messages: [],
      tools: [echoTool],
    });
    expect(result.steps).toBe(2);
    expect(result.text).toBe('جمع بندی');
  });

  it('retries without tools when the provider rejects them', async () => {
    const calls: LlmCompletionInput[] = [];
    const llm: LlmProvider = {
      complete: async () => 'answer',
      stream: async function* () {
        yield 'answer';
      },
      completeWithTools: async (input) => {
        calls.push(input);
        if (calls.length === 1) throw new Error('tools unsupported');
        return { content: 'answer', toolCalls: [] };
      },
    };
    const result = await new AgentRunner(llm, configStub()).run({
      mode: 'tutor',
      context,
      systemPrompt: 'system',
      messages: [],
      tools: [echoTool],
    });
    expect(result.text).toBe('answer');
    expect(calls).toHaveLength(2);
    expect(calls[1]?.tools).toBeUndefined();
  });
});
