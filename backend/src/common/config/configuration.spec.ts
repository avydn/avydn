import configuration from './configuration';
import { validateEnv } from './env.validation';

const REQUIRED_ENV = {
  DATABASE_URL: 'postgresql://novis:novis@localhost:5432/novis',
  MINIO_ROOT_PASSWORD: 'minio-secret',
  JWT_ACCESS_SECRET: 'access-secret-16',
  JWT_REFRESH_SECRET: 'refresh-secret-16',
};

// Production requires >=32-char, non-placeholder JWT secrets (#17).
const PRODUCTION_ENV = {
  ...REQUIRED_ENV,
  NODE_ENV: 'production',
  PAYMENT_PROVIDER: 'zarinpal',
  ZARINPAL_MERCHANT_ID: 'merchant-id-value',
  API_PUBLIC_URL: 'https://api.novis.app',
  APP_PUBLIC_URL: 'https://novis.app',
  JWT_ACCESS_SECRET: 'prod-access-secret-0123456789abcdef',
  JWT_REFRESH_SECRET: 'prod-refresh-secret-0123456789abcde',
};

describe('configuration messaging.demoAutoreply (#258)', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (!(key in originalEnv)) delete process.env[key];
    }
    Object.assign(process.env, originalEnv);
  });

  // Mirrors ConfigModule.forRoot({ validate, load }): the environment is
  // already in process.env, then the validated output is written back into it
  // before the configuration factory runs.
  function resolvedDemoAutoreply(env: Record<string, unknown>): boolean {
    delete process.env.MESSAGING_DEMO_AUTOREPLY;
    for (const [key, value] of Object.entries(env)) {
      process.env[key] = String(value);
    }
    const validated = validateEnv(env);
    for (const [key, value] of Object.entries(validated)) {
      if (!(key in process.env)) process.env[key] = String(value);
    }
    return configuration().messaging.demoAutoreply;
  }

  it('defaults to true in development when unset', () => {
    expect(
      resolvedDemoAutoreply({ ...REQUIRED_ENV, NODE_ENV: 'development' }),
    ).toBe(true);
  });

  it('defaults to false in production when unset', () => {
    expect(resolvedDemoAutoreply(PRODUCTION_ENV)).toBe(false);
  });

  it.each(['true', '1'])(
    'keeps explicit MESSAGING_DEMO_AUTOREPLY=%s in production',
    (value) => {
      expect(
        resolvedDemoAutoreply({
          ...PRODUCTION_ENV,
          MESSAGING_DEMO_AUTOREPLY: value,
        }),
      ).toBe(true);
    },
  );

  it.each(['false', '0'])(
    'keeps explicit MESSAGING_DEMO_AUTOREPLY=%s in development',
    (value) => {
      expect(
        resolvedDemoAutoreply({
          ...REQUIRED_ENV,
          NODE_ENV: 'development',
          MESSAGING_DEMO_AUTOREPLY: value,
        }),
      ).toBe(false);
    },
  );
});
