import { resolvePinoTransport } from './pino-transport';

describe('resolvePinoTransport', () => {
  it('does not use pino-pretty in production', () => {
    expect(resolvePinoTransport('production')).toBeUndefined();
  });

  it('uses pino-pretty when the package is installed', () => {
    expect(resolvePinoTransport('development')).toEqual({
      target: 'pino-pretty',
      options: { singleLine: true },
    });
  });
});
