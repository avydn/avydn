import { isSwaggerEnabled } from './swagger-policy';

describe('isSwaggerEnabled', () => {
  it('disables Swagger in production', () => {
    expect(isSwaggerEnabled('production')).toBe(false);
  });

  it.each(['development', 'test', 'local', ''])(
    'enables Swagger in %s',
    (nodeEnv) => {
      expect(isSwaggerEnabled(nodeEnv)).toBe(true);
    },
  );
});
