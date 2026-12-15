import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthUser } from './auth-user';
import { AUTH_USER_KEY } from './auth-user';

/**
 * Resolves the authenticated user set by AuthGuard.
 * Identity module will later issue JWTs; Profile only depends on AuthUser shape.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const request = ctx
      .switchToHttp()
      .getRequest<{ [AUTH_USER_KEY]?: AuthUser }>();
    const user = request[AUTH_USER_KEY];
    if (!user) {
      throw new Error('CurrentUser used without AuthGuard');
    }
    return user;
  },
);
