import { Logger } from '@nestjs/common';

jest.mock(
  '@sentry/node',
  () => {
    throw new Error('Cannot find module @sentry/node');
  },
  { virtual: true },
);

import { initErrorReporting } from './error-report';

describe('initErrorReporting without a vendor (#245)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('warns instead of silently disabling reporting when a DSN is set', () => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);

    const enabled = initErrorReporting({
      dsn: 'https://key@sentry.example/1',
      environment: 'test',
    });

    expect(enabled).toBe(false);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('@sentry/node'));
  });

  it('stays silent without a DSN', () => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);

    expect(initErrorReporting({ dsn: '', environment: 'test' })).toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });
});
