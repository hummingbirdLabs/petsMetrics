import app from '../apps/api/src/index';
import type { Env } from '../apps/api/src/types';

// Single Pages Functions entry.
// - /api and /api/* are handled by the Hono app.
// - Extension-less GET requests fall back to index.html for client-side routing.
// - Everything else is passed through to Pages static assets.
export const onRequest: PagesFunction<Env> = (context) => {
  const url = new URL(context.request.url);

  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    return app.fetch(context.request, context.env);
  }

  const isGet = context.request.method === 'GET' || context.request.method === 'HEAD';
  const hasFileExtension = /\.[a-zA-Z0-9]+$/.test(url.pathname);
  if (isGet && !hasFileExtension) {
    return context.next('/index.html');
  }

  return context.next();
};
