import { registerAs } from '@nestjs/config';

function envBoolean(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return raw === 'true' || raw === '1';
}

export default registerAs('app', () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3001),
  apiPrefix: process.env.API_PREFIX ?? 'api/v1',
  corsOrigin:
    process.env.CORS_ORIGIN ?? 'http://localhost:3000,http://127.0.0.1:3000',
  databaseUrl: process.env.DATABASE_URL,
  redis: {
    host: process.env.REDIS_HOST ?? 'localhost',
    port: Number(process.env.REDIS_PORT ?? 6379),
    url: process.env.REDIS_URL ?? 'redis://localhost:6379',
  },
  minio: {
    endpoint: process.env.MINIO_ENDPOINT ?? 'localhost',
    port: Number(process.env.MINIO_API_PORT ?? 9000),
    bucket: process.env.MINIO_BUCKET ?? 'novis',
    accessKey: process.env.MINIO_ROOT_USER ?? 'novisminio',
    secretKey: process.env.MINIO_ROOT_PASSWORD,
    useSsl: process.env.MINIO_USE_SSL === 'true',
    publicEndpoint:
      process.env.MINIO_PUBLIC_ENDPOINT ||
      process.env.MINIO_ENDPOINT ||
      'localhost',
    publicPort: Number(
      process.env.MINIO_PUBLIC_PORT ?? process.env.MINIO_API_PORT ?? 9000,
    ),
    publicUseSsl: process.env.MINIO_PUBLIC_USE_SSL
      ? process.env.MINIO_PUBLIC_USE_SSL === 'true'
      : process.env.MINIO_USE_SSL === 'true',
    signedUrlTtlSeconds: 15 * 60,
    // S3 request timeouts (#123); see env.validation.ts.
    connectTimeoutMs: Number(process.env.MINIO_CONNECT_TIMEOUT_MS ?? 2_000),
    requestTimeoutMs: Number(process.env.MINIO_REQUEST_TIMEOUT_MS ?? 30_000),
  },
  ocr: {
    provider:
      process.env.OCR_PROVIDER ??
      (process.env.NODE_ENV === 'test' ? 'fake' : 'tesseract'),
    googleVisionApiKey: process.env.GOOGLE_VISION_API_KEY ?? '',
    // Async OCR queue (#7): bounded BullMQ retries with exponential backoff.
    maxAttempts: Number(process.env.OCR_MAX_ATTEMPTS ?? 3),
    backoffMs: Number(process.env.OCR_BACKOFF_MS ?? 1000),
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
    refreshTtl: process.env.JWT_REFRESH_TTL ?? '7d',
  },
  llm: {
    apiKey: process.env.LLM_API_KEY ?? '',
    baseUrl: process.env.LLM_BASE_URL ?? 'https://api.openai.com/v1',
    model: process.env.LLM_MODEL ?? 'gpt-4o-mini',
    timeoutMs: Number(process.env.LLM_TIMEOUT_MS ?? 60_000),
  },
  rag: {
    enabled: envBoolean('RAG_ENABLED', true),
    embeddingApiKey:
      process.env.EMBEDDING_API_KEY || process.env.LLM_API_KEY || '',
    embeddingBaseUrl:
      process.env.EMBEDDING_BASE_URL ?? 'https://api.openai.com/v1',
    embeddingModel: process.env.EMBEDDING_MODEL ?? 'text-embedding-3-small',
    embeddingDimensions: Number(process.env.EMBEDDING_DIMENSIONS ?? 1536),
    topK: Number(process.env.RAG_TOP_K ?? 5),
    minScore: Number(process.env.RAG_MIN_SCORE ?? 0.2),
  },
  agent: {
    maxSteps: Number(process.env.AGENT_MAX_STEPS ?? 4),
    timeoutMs: Number(process.env.AGENT_TIMEOUT_MS ?? 30_000),
  },
  exam: {
    essayLlmGrading: envBoolean('EXAM_ESSAY_LLM_GRADING', false),
  },
  messaging: {
    demoAutoreply: envBoolean(
      'MESSAGING_DEMO_AUTOREPLY',
      process.env.NODE_ENV !== 'production',
    ),
    supportUserId: process.env.MESSAGING_SUPPORT_USER_ID ?? '',
  },
  analytics: {
    rankEstimationEnabled: envBoolean('RANK_ESTIMATION_ENABLED', true),
  },
  billing: {
    provider: process.env.PAYMENT_PROVIDER ?? 'fake',
    apiPublicUrl: process.env.API_PUBLIC_URL ?? 'http://localhost:3001',
    appPublicUrl: process.env.APP_PUBLIC_URL ?? 'http://localhost:3000',
    zarinpal: {
      merchantId: process.env.ZARINPAL_MERCHANT_ID ?? '',
      accessToken: process.env.ZARINPAL_ACCESS_TOKEN ?? '',
      sandbox:
        process.env.ZARINPAL_SANDBOX === undefined ||
        process.env.ZARINPAL_SANDBOX === ''
          ? process.env.NODE_ENV !== 'production'
          : process.env.ZARINPAL_SANDBOX === 'true',
    },
  },
  mail: {
    driver:
      process.env.MAIL_DRIVER ??
      (process.env.NODE_ENV === 'production' ? 'smtp' : 'console'),
    host: process.env.MAIL_HOST ?? '',
    port: Number(process.env.MAIL_PORT ?? 587),
    user: process.env.MAIL_USER ?? '',
    password: process.env.MAIL_PASSWORD ?? '',
    secure: process.env.MAIL_SECURE === 'true',
    from: process.env.MAIL_FROM ?? 'Novis <noreply@novis.app>',
    tlsServername: process.env.MAIL_TLS_SERVERNAME ?? '',
    // SMTP timeouts (#123); see env.validation.ts.
    connectionTimeoutMs: Number(
      process.env.MAIL_CONNECTION_TIMEOUT_MS ?? 10_000,
    ),
    greetingTimeoutMs: Number(process.env.MAIL_GREETING_TIMEOUT_MS ?? 10_000),
    socketTimeoutMs: Number(process.env.MAIL_SOCKET_TIMEOUT_MS ?? 60_000),
  },
  logLevel: process.env.LOG_LEVEL ?? 'info',
  sentry: {
    dsn: process.env.SENTRY_DSN ?? '',
    environment:
      process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV ?? 'development',
  },
}));
