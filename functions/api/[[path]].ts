import app from '../../apps/api/src/index';
import type { Env } from '../../apps/api/src/types';

// Cloudflare Pages Functions entry: /api and /api/* are handled by the Hono app.
export const onRequest: PagesFunction<Env> = (context) =>
  app.fetch(context.request, context.env);
