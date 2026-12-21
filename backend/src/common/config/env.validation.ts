import { z } from 'zod';

const jwtTtlSchema = z
  .string()
  .regex(/^\d+[smhd]$/i, 'Must be a duration like 15m or 7d');

const booleanString = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => value === true || value === 'true' || value === '1');

// Placeholder JWT secrets shipped in compose/env examples (#17). Their
// prefixes are also rejected in production even when padded to >=32 chars.
const KNOWN_PLACEHOLDER_JWT_SECRETS = new Set([
  'change-me-access-secret-dev-only',
  'change-me-refresh-secret-dev-only',
  'ci-access-secret-16',
  'ci-refresh-secret-16',
]);
const PLACEHOLDER_JWT_SECRET_PREFIXES = ['change-me', 'fill-me'];
const PROD_JWT_SECRET_MIN_LENGTH = 32;

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().positive().default(3001),
    API_PREFIX: z.string().default('api/v1'),
    CORS_ORIGIN: z
      .string()
      .default('http://localhost:3000,http://127.0.0.1:3000'),

    DATABASE_URL: z.string().min(1),

    REDIS_HOST: z.string().default('localhost'),
    REDIS_PORT: z.coerce.number().int().positive().default(6379),
    REDIS_URL: z.string().default('redis://localhost:6379'),

    MINIO_ENDPOINT: z.string().default('localhost'),
    MINIO_API_PORT: z.coerce.number().int().positive().default(9000),
    MINIO_BUCKET: z.string().default('novis'),
    MINIO_ROOT_USER: z.string().default('novisminio'),
    MINIO_ROOT_PASSWORD: z.string().min(1),
    MINIO_USE_SSL: z
      .union([z.boolean(), z.string()])
      .transform((value) => value === true || value === 'true')
      .default(false),
    MINIO_PUBLIC_ENDPOINT: z.string().optional(),
    MINIO_PUBLIC_PORT: z.coerce.number().int().positive().optional(),
    MINIO_PUBLIC_USE_SSL: z.union([z.boolean(), z.string()]).optional(),
    // S3 request timeouts (#123): AWS SDK defaults both to 0 (no cap), so a
    // suspended storage endpoint can pin an upload indefinitely.
    MINIO_CONNECT_TIMEOUT_MS: z.coerce.number().int().positive().default(2_000),
    MINIO_REQUEST_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(30_000),

    OCR_PROVIDER: z.enum(['tesseract', 'google-vision', 'fake']).optional(),
    GOOGLE_VISION_API_KEY: z.string().optional().default(''),
    OCR_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
    OCR_BACKOFF_MS: z.coerce.number().int().positive().default(1000),

    JWT_ACCESS_SECRET: z.string().min(16),
    JWT_REFRESH_SECRET: z.string().min(16),
    JWT_ACCESS_TTL: jwtTtlSchema.default('15m'),
    JWT_REFRESH_TTL: jwtTtlSchema.default('7d'),

    LLM_API_KEY: z.string().optional().default(''),
    LLM_BASE_URL: z.string().default('https://api.openai.com/v1'),
    LLM_MODEL: z.string().default('gpt-4o-mini'),
    LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000),

    RAG_ENABLED: booleanString.default(true),
    EMBEDDING_API_KEY: z.string().optional().default(''),
    EMBEDDING_BASE_URL: z.string().default('https://api.openai.com/v1'),
    EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
    EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(1536),
    RAG_TOP_K: z.coerce.number().int().min(1).max(20).default(5),
    RAG_MIN_SCORE: z.coerce.number().min(0).max(1).default(0.2),
    AGENT_MAX_STEPS: z.coerce.number().int().min(1).max(10).default(4),
    AGENT_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
    EXAM_ESSAY_LLM_GRADING: booleanString.default(false),
    // No schema default (#258): configuration.ts owns the environment-aware
    // default (true outside production, false in production). A zod default
    // here would be written back into process.env by @nestjs/config and make
    // that fallback dead.
    MESSAGING_DEMO_AUTOREPLY: booleanString.optional(),
    MESSAGING_SUPPORT_USER_ID: z.string().optional().default(''),
    RANK_ESTIMATION_ENABLED: booleanString.default(true),

    PAYMENT_PROVIDER: z.enum(['fake', 'zarinpal']).default('fake'),
    ZARINPAL_MERCHANT_ID: z.string().optional().default(''),
    // Personal access token for POST /pg/v4/payment/refund.json (#6).
    // Optional: checkout works without it; refunds fail closed until set.
    ZARINPAL_ACCESS_TOKEN: z.string().optional().default(''),
    ZARINPAL_SANDBOX: z
      .union([z.boolean(), z.string()])
      .transform((value) => value === true || value === 'true')
      .optional(),
    API_PUBLIC_URL: z.string().default('http://localhost:3001'),
    APP_PUBLIC_URL: z.string().default('http://localhost:3000'),

    MAIL_DRIVER: z.enum(['console', 'smtp']).optional(),
    MAIL_HOST: z.string().optional().default(''),
    MAIL_PORT: z.coerce.number().int().positive().default(587),
    MAIL_USER: z.string().optional().default(''),
    MAIL_PASSWORD: z.string().optional().default(''),
    MAIL_SECURE: z
      .union([z.boolean(), z.string()])
      .transform((value) => value === true || value === 'true')
      .optional()
      .default(false),
    MAIL_FROM: z.string().optional().default('Novis <noreply@novis.app>'),
    MAIL_TLS_SERVERNAME: z.string().optional().default(''),
    // SMTP timeouts (#123): nodemailer defaults are 2 min to connect, 30 s for
    // the greeting and 10 min of socket inactivity, which pins the signup or
    // password-reset request that awaits the send.
    MAIL_CONNECTION_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(10_000),
    MAIL_GREETING_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(10_000),
    MAIL_SOCKET_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000),

    SENTRY_DSN: z.string().optional().default(''),
    SENTRY_ENVIRONMENT: z.string().optional().default(''),

    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
  })
  .refine((env) => env.JWT_ACCESS_SECRET !== env.JWT_REFRESH_SECRET, {
    message: 'JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different',
    path: ['JWT_REFRESH_SECRET'],
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;

    const jwtSecrets: Array<[string, string]> = [
      ['JWT_ACCESS_SECRET', env.JWT_ACCESS_SECRET],
      ['JWT_REFRESH_SECRET', env.JWT_REFRESH_SECRET],
    ];
    for (const [field, secret] of jwtSecrets) {
      const normalized = secret.trim().toLowerCase();
      if (
        KNOWN_PLACEHOLDER_JWT_SECRETS.has(normalized) ||
        PLACEHOLDER_JWT_SECRET_PREFIXES.some((prefix) =>
          normalized.startsWith(prefix),
        )
      ) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: `${field} must not be a known placeholder/default in production; generate a random secret (e.g. openssl rand -hex 32)`,
        });
      } else if (secret.length < PROD_JWT_SECRET_MIN_LENGTH) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: `${field} must be at least ${PROD_JWT_SECRET_MIN_LENGTH} characters in production; generate a random secret (e.g. openssl rand -hex 32)`,
        });
      }
    }

    if (env.PAYMENT_PROVIDER === 'fake') {
      ctx.addIssue({
        code: 'custom',
        path: ['PAYMENT_PROVIDER'],
        message: 'PAYMENT_PROVIDER=fake is not allowed in production',
      });
    }

    if (env.MAIL_DRIVER === 'console') {
      ctx.addIssue({
        code: 'custom',
        path: ['MAIL_DRIVER'],
        message:
          'MAIL_DRIVER=console is not allowed in production; set MAIL_DRIVER=smtp with MAIL_HOST',
      });
    }

    if (!env.ZARINPAL_MERCHANT_ID.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['ZARINPAL_MERCHANT_ID'],
        message: 'ZARINPAL_MERCHANT_ID is required in production',
      });
    }

    if (!isPublicHttpsUrl(env.API_PUBLIC_URL)) {
      ctx.addIssue({
        code: 'custom',
        path: ['API_PUBLIC_URL'],
        message:
          'API_PUBLIC_URL must be https in production (localhost http is allowed for local compose)',
      });
    }

    if (!isPublicHttpsUrl(env.APP_PUBLIC_URL)) {
      ctx.addIssue({
        code: 'custom',
        path: ['APP_PUBLIC_URL'],
        message:
          'APP_PUBLIC_URL must be https in production (localhost http is allowed for local compose)',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

function isPublicHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    const host = parsed.hostname;
    if (host === 'localhost' || host === '127.0.0.1') return true;
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateEnv(config: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(config);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return parsed.data;
}
