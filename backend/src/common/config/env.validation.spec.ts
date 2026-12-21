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

// Production requires >=32-char, non-placeholder JWT secrets (#17).
const PROD_ACCESS_SECRET = 'prod-access-secret-0123456789abcdef';
const PROD_REFRESH_SECRET = 'prod-refresh-secret-0123456789abcde';

function productionEnv(overrides: Record<string, unknown> = {}) {
  return baseEnv({
    NODE_ENV: 'production',
    PAYMENT_PROVIDER: 'zarinpal',
    ZARINPAL_MERCHANT_ID: 'merchant-id-value',
    API_PUBLIC_URL: 'https://api.novis.app',
    APP_PUBLIC_URL: 'https://novis.app',
    JWT_ACCESS_SECRET: PROD_ACCESS_SECRET,
    JWT_REFRESH_SECRET: PROD_REFRESH_SECRET,
    ...overrides,
  });
}

describe('validateEnv billing (production)', () => {
  it('rejects the fake gateway in production', () => {
    expect(() =>
      validateEnv(productionEnv({ PAYMENT_PROVIDER: 'fake' })),
    ).toThrow(/PAYMENT_PROVIDER=fake is not allowed in production/);
  });

  it('rejects production without a merchant id', () => {
    expect(() =>
      validateEnv(productionEnv({ ZARINPAL_MERCHANT_ID: '' })),
    ).toThrow(/ZARINPAL_MERCHANT_ID is required in production/);
  });

  it('rejects a public http callback URL in production', () => {
    expect(() =>
      validateEnv(
        productionEnv({ API_PUBLIC_URL: 'http://staging.novis.app' }),
      ),
    ).toThrow(/API_PUBLIC_URL must be https/);
  });

  it('accepts zarinpal + merchant + https in production', () => {
    const env = validateEnv(productionEnv({ ZARINPAL_SANDBOX: 'false' }));
    expect(env.PAYMENT_PROVIDER).toBe('zarinpal');
    expect(env.ZARINPAL_SANDBOX).toBe(false);
  });

  it('allows localhost http in production for local compose', () => {
    const env = validateEnv(
      productionEnv({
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

describe('validateEnv JWT secrets (production, #17)', () => {
  it.each([
    ['JWT_ACCESS_SECRET', 'change-me-access-secret-dev-only'],
    ['JWT_REFRESH_SECRET', 'change-me-refresh-secret-dev-only'],
    ['JWT_ACCESS_SECRET', 'ci-access-secret-16'],
    ['JWT_REFRESH_SECRET', 'ci-refresh-secret-16'],
    // .env.staging.example placeholders: >=32 chars, still rejected.
    ['JWT_ACCESS_SECRET', 'fill-me-staging-access-secret-min-16-chars'],
    ['JWT_REFRESH_SECRET', 'fill-me-staging-refresh-secret-min-16-chars'],
    // Prefix rule applies even when the value is long enough.
    [
      'JWT_ACCESS_SECRET',
      'change-me-access-secret-dev-only-padding-to-32-plus',
    ],
  ])('rejects known placeholder %s=%s in production', (field, value) => {
    expect(() => validateEnv(productionEnv({ [field]: value }))).toThrow(
      new RegExp(`${field} must not be a known placeholder`),
    );
  });

  it('rejects both compose defaults together in production', () => {
    expect(() =>
      validateEnv(
        productionEnv({
          JWT_ACCESS_SECRET: 'change-me-access-secret-dev-only',
          JWT_REFRESH_SECRET: 'change-me-refresh-secret-dev-only',
        }),
      ),
    ).toThrow(/JWT_ACCESS_SECRET must not be a known placeholder/);
  });

  it.each([
    ['JWT_ACCESS_SECRET', 'a'.repeat(31)],
    ['JWT_REFRESH_SECRET', 'b'.repeat(31)],
  ])('rejects a <32-char %s in production', (field, value) => {
    expect(() => validateEnv(productionEnv({ [field]: value }))).toThrow(
      new RegExp(`${field} must be at least 32 characters in production`),
    );
  });

  it('accepts exactly 32-char secrets in production', () => {
    const env = validateEnv(
      productionEnv({
        JWT_ACCESS_SECRET: 'a'.repeat(32),
        JWT_REFRESH_SECRET: 'b'.repeat(32),
      }),
    );
    expect(env.JWT_ACCESS_SECRET).toHaveLength(32);
    expect(env.JWT_REFRESH_SECRET).toHaveLength(32);
  });

  it('still accepts the dev defaults outside production', () => {
    const env = validateEnv(
      baseEnv({
        NODE_ENV: 'development',
        JWT_ACCESS_SECRET: 'change-me-access-secret-dev-only',
        JWT_REFRESH_SECRET: 'change-me-refresh-secret-dev-only',
      }),
    );
    expect(env.JWT_ACCESS_SECRET).toBe('change-me-access-secret-dev-only');
    expect(env.JWT_REFRESH_SECRET).toBe('change-me-refresh-secret-dev-only');
  });

  it('still accepts the CI secrets in test', () => {
    const env = validateEnv(
      baseEnv({
        NODE_ENV: 'test',
        JWT_ACCESS_SECRET: 'ci-access-secret-16',
        JWT_REFRESH_SECRET: 'ci-refresh-secret-16',
      }),
    );
    expect(env.JWT_ACCESS_SECRET).toBe('ci-access-secret-16');
    expect(env.JWT_REFRESH_SECRET).toBe('ci-refresh-secret-16');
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
    // #258: no schema default; configuration.ts owns the environment-aware
    // default (true outside production, false in production).
    expect(env.MESSAGING_DEMO_AUTOREPLY).toBeUndefined();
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

describe('validateEnv mail driver (production, #114)', () => {
  it('rejects MAIL_DRIVER=console in production', () => {
    expect(() =>
      validateEnv(productionEnv({ MAIL_DRIVER: 'console' })),
    ).toThrow(/MAIL_DRIVER=console is not allowed in production/);
  });

  it('accepts MAIL_DRIVER=smtp in production', () => {
    const env = validateEnv(productionEnv({ MAIL_DRIVER: 'smtp' }));
    expect(env.MAIL_DRIVER).toBe('smtp');
  });

  it('accepts an unset MAIL_DRIVER in production (configuration defaults to smtp)', () => {
    const env = validateEnv(productionEnv());
    expect(env.MAIL_DRIVER).toBeUndefined();
  });

  it.each(['development', 'test'])(
    'allows MAIL_DRIVER=console in %s',
    (nodeEnv) => {
      const env = validateEnv(
        baseEnv({ NODE_ENV: nodeEnv, MAIL_DRIVER: 'console' }),
      );
      expect(env.MAIL_DRIVER).toBe('console');
    },
  );
});

describe('validateEnv dependency timeouts (#123)', () => {
  it('applies bounded defaults for SMTP and S3 when unset', () => {
    const env = validateEnv(baseEnv());
    expect(env.MAIL_CONNECTION_TIMEOUT_MS).toBe(10_000);
    expect(env.MAIL_GREETING_TIMEOUT_MS).toBe(10_000);
    expect(env.MAIL_SOCKET_TIMEOUT_MS).toBe(60_000);
    expect(env.MINIO_CONNECT_TIMEOUT_MS).toBe(2_000);
    expect(env.MINIO_REQUEST_TIMEOUT_MS).toBe(30_000);
  });

  it('accepts positive overrides', () => {
    const env = validateEnv(
      baseEnv({
        MAIL_CONNECTION_TIMEOUT_MS: '3000',
        MAIL_GREETING_TIMEOUT_MS: '4000',
        MAIL_SOCKET_TIMEOUT_MS: '5000',
        MINIO_CONNECT_TIMEOUT_MS: '1500',
        MINIO_REQUEST_TIMEOUT_MS: '7000',
      }),
    );
    expect(env.MAIL_CONNECTION_TIMEOUT_MS).toBe(3_000);
    expect(env.MAIL_GREETING_TIMEOUT_MS).toBe(4_000);
    expect(env.MAIL_SOCKET_TIMEOUT_MS).toBe(5_000);
    expect(env.MINIO_CONNECT_TIMEOUT_MS).toBe(1_500);
    expect(env.MINIO_REQUEST_TIMEOUT_MS).toBe(7_000);
  });

  it.each([
    'MAIL_CONNECTION_TIMEOUT_MS',
    'MAIL_GREETING_TIMEOUT_MS',
    'MAIL_SOCKET_TIMEOUT_MS',
    'MINIO_CONNECT_TIMEOUT_MS',
    'MINIO_REQUEST_TIMEOUT_MS',
  ])('rejects a non-positive %s', (key) => {
    expect(() => validateEnv(baseEnv({ [key]: '0' }))).toThrow(new RegExp(key));
  });
});
