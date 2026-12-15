import { validateEnv } from './env.validation';

function baseEnv(overrides: Record<string, unknown> = {}) {
  return {
    DATABASE_URL: 'postgresql://novis:novis@localhost:5432/novis',
    MINIO_ROOT_PASSWORD: 'minio-secret',
    JWT_ACCESS_SECRET: 'access-secret-16',
    JWT_REFRESH_SECRET: 'refresh-secret-16',
    ...overrides,
  };
}

describe('validateEnv billing (production)', () => {
  it('rejects the fake gateway in production', () => {
    expect(() =>
      validateEnv(
        baseEnv({
          NODE_ENV: 'production',
          PAYMENT_PROVIDER: 'fake',
          ZARINPAL_MERCHANT_ID: 'merchant-id-value',
          API_PUBLIC_URL: 'https://api.novis.app',
          APP_PUBLIC_URL: 'https://novis.app',
        }),
      ),
    ).toThrow(/PAYMENT_PROVIDER=fake is not allowed in production/);
  });

  it('rejects production without a merchant id', () => {
    expect(() =>
      validateEnv(
        baseEnv({
          NODE_ENV: 'production',
          PAYMENT_PROVIDER: 'zarinpal',
          ZARINPAL_MERCHANT_ID: '',
          API_PUBLIC_URL: 'https://api.novis.app',
          APP_PUBLIC_URL: 'https://novis.app',
        }),
      ),
    ).toThrow(/ZARINPAL_MERCHANT_ID is required in production/);
  });

  it('rejects a public http callback URL in production', () => {
    expect(() =>
      validateEnv(
        baseEnv({
          NODE_ENV: 'production',
          PAYMENT_PROVIDER: 'zarinpal',
          ZARINPAL_MERCHANT_ID: 'merchant-id-value',
          API_PUBLIC_URL: 'http://staging.novis.app',
          APP_PUBLIC_URL: 'https://novis.app',
        }),
      ),
    ).toThrow(/API_PUBLIC_URL must be https/);
  });

  it('accepts zarinpal + merchant + https in production', () => {
    const env = validateEnv(
      baseEnv({
        NODE_ENV: 'production',
        PAYMENT_PROVIDER: 'zarinpal',
        ZARINPAL_MERCHANT_ID: 'merchant-id-value',
        ZARINPAL_SANDBOX: 'false',
        API_PUBLIC_URL: 'https://api.novis.app',
        APP_PUBLIC_URL: 'https://novis.app',
      }),
    );
    expect(env.PAYMENT_PROVIDER).toBe('zarinpal');
    expect(env.ZARINPAL_SANDBOX).toBe(false);
  });

  it('allows localhost http in production for local compose', () => {
    const env = validateEnv(
      baseEnv({
        NODE_ENV: 'production',
        PAYMENT_PROVIDER: 'zarinpal',
        ZARINPAL_MERCHANT_ID: 'merchant-id-value',
        API_PUBLIC_URL: 'http://localhost',
        APP_PUBLIC_URL: 'http://127.0.0.1',
      }),
    );
    expect(env.API_PUBLIC_URL).toBe('http://localhost');
  });

  it('still allows the fake gateway outside production', () => {
    const env = validateEnv(baseEnv({ NODE_ENV: 'development' }));
    expect(env.PAYMENT_PROVIDER).toBe('fake');
  });
});

describe('validateEnv feature flags', () => {
  it('applies safe defaults when the flags are absent', () => {
    const env = validateEnv(baseEnv());
    expect(env.RAG_ENABLED).toBe(true);
    expect(env.EMBEDDING_API_KEY).toBe('');
    expect(env.EMBEDDING_BASE_URL).toBe('https://api.openai.com/v1');
    expect(env.EMBEDDING_MODEL).toBe('text-embedding-3-small');
    expect(env.EMBEDDING_DIMENSIONS).toBe(1536);
    expect(env.RAG_TOP_K).toBe(5);
    expect(env.RAG_MIN_SCORE).toBe(0.2);
    expect(env.AGENT_MAX_STEPS).toBe(4);
    expect(env.AGENT_TIMEOUT_MS).toBe(30_000);
    expect(env.EXAM_ESSAY_LLM_GRADING).toBe(false);
    expect(env.MESSAGING_DEMO_AUTOREPLY).toBe(false);
    expect(env.RANK_ESTIMATION_ENABLED).toBe(true);
  });

  it('parses string booleans and numeric overrides', () => {
    const env = validateEnv(
      baseEnv({
        RAG_ENABLED: 'false',
        EXAM_ESSAY_LLM_GRADING: '1',
        MESSAGING_DEMO_AUTOREPLY: 'true',
        RANK_ESTIMATION_ENABLED: '0',
        RAG_TOP_K: '8',
        RAG_MIN_SCORE: '0.5',
        AGENT_MAX_STEPS: '6',
        AGENT_TIMEOUT_MS: '5000',
        EMBEDDING_DIMENSIONS: '768',
      }),
    );
    expect(env.RAG_ENABLED).toBe(false);
    expect(env.EXAM_ESSAY_LLM_GRADING).toBe(true);
    expect(env.MESSAGING_DEMO_AUTOREPLY).toBe(true);
    expect(env.RANK_ESTIMATION_ENABLED).toBe(false);
    expect(env.RAG_TOP_K).toBe(8);
    expect(env.RAG_MIN_SCORE).toBe(0.5);
    expect(env.AGENT_MAX_STEPS).toBe(6);
    expect(env.AGENT_TIMEOUT_MS).toBe(5000);
    expect(env.EMBEDDING_DIMENSIONS).toBe(768);
  });

  it.each([
    ['RAG_ENABLED', 'yes'],
    ['RAG_TOP_K', '0'],
    ['RAG_TOP_K', '21'],
    ['RAG_MIN_SCORE', '1.5'],
    ['AGENT_MAX_STEPS', '0'],
    ['AGENT_MAX_STEPS', '11'],
    ['AGENT_TIMEOUT_MS', '0'],
    ['EMBEDDING_DIMENSIONS', 'abc'],
  ])('rejects invalid %s=%s', (key, value) => {
    expect(() => validateEnv(baseEnv({ [key]: value }))).toThrow(
      /Invalid environment configuration/,
    );
  });
});
