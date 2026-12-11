import { createMiddleware } from 'hono/factory';
import { getCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import type { Context } from 'hono';
import type { AppEnv, SessionPayload } from '../types';
import { verifyJwt } from '../lib/jwt';
import { loadSessionUser } from '../lib/session';
import { SESSION_COOKIE } from '../lib/constants';

export const sessionMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    const payload = await verifyJwt(token, c.env.JWT_SECRET);
    if (payload && typeof payload.sub === 'string') {
      const user = await loadSessionUser(c.env.DB, payload.sub);
      if (user) {
        c.set('user', user);
        c.set('session', payload as unknown as SessionPayload);
      }
    }
  }
  await next();
});

export function requireUser(c: Context<AppEnv>) {
  const user = c.get('user');
  if (!user) throw new HTTPException(401, { message: 'unauthenticated' });
  return user;
}

export function requireTenantAccess(c: Context<AppEnv>, tenantId: string) {
  const user = requireUser(c);
  if (user.platformAdmin) return 'platform_admin' as const;
  const membership = user.memberships.find((m) => m.tenantId === tenantId);
  if (!membership) throw new HTTPException(403, { message: 'forbidden' });
  return membership.role;
}
