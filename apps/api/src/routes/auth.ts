import { Hono } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import type { CookieOptions } from 'hono/utils/cookie';
import type { AppEnv } from '../types';
import { SESSION_COOKIE, SESSION_TTL_SECONDS } from '../lib/constants';
import { verifyPassword } from '../lib/password';
import { signJwt } from '../lib/jwt';
import { buildBootstrap, loadSessionUser, roleInTenant } from '../lib/session';
import { requireUser } from '../middleware/session';

const auth = new Hono<AppEnv>();

function cookieOptions(c: Parameters<typeof setCookie>[0]): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
    secure: new URL(c.req.url).protocol === 'https:',
  };
}

auth.post('/login', async (c) => {
  const body = (await c.req.json().catch(() => null)) as { email?: string; password?: string } | null;
  const email = body?.email?.trim().toLowerCase();
  const password = body?.password ?? '';

  if (!email || !password) {
    return c.json({ error: 'missing_credentials' }, 400);
  }

  const row = await c.env.DB.prepare('SELECT id, password_hash FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string; password_hash: string }>();

  if (!row || !(await verifyPassword(password, row.password_hash))) {
    return c.json({ error: 'invalid_credentials' }, 401);
  }

  const user = await loadSessionUser(c.env.DB, row.id);
  if (!user) return c.json({ error: 'invalid_credentials' }, 401);

  const bootstrap = await buildBootstrap(c.env.DB, user, null);
  const token = await signJwt(
    { sub: user.id, tid: bootstrap.activeTenant?.id },
    c.env.JWT_SECRET,
    SESSION_TTL_SECONDS,
  );

  setCookie(c, SESSION_COOKIE, token, cookieOptions(c));
  return c.json(bootstrap);
});

auth.post('/logout', (c) => {
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

auth.get('/me', async (c) => {
  const user = requireUser(c);
  const session = c.get('session');
  return c.json(await buildBootstrap(c.env.DB, user, session?.tid));
});

auth.post('/switch-tenant', async (c) => {
  const user = requireUser(c);
  const body = (await c.req.json().catch(() => null)) as { tenantId?: string } | null;
  const tenantId = body?.tenantId;

  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  const tenant = await c.env.DB.prepare('SELECT id FROM tenants WHERE id = ?')
    .bind(tenantId)
    .first<{ id: string }>();
  if (!tenant) return c.json({ error: 'tenant_not_found' }, 404);

  if (!user.platformAdmin && !roleInTenant(user, tenantId)) {
    return c.json({ error: 'forbidden' }, 403);
  }

  const bootstrap = await buildBootstrap(c.env.DB, user, tenantId);
  const token = await signJwt(
    { sub: user.id, tid: tenantId },
    c.env.JWT_SECRET,
    SESSION_TTL_SECONDS,
  );

  setCookie(c, SESSION_COOKIE, token, cookieOptions(c));
  return c.json(bootstrap);
});

export default auth;
