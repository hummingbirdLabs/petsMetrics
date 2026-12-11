import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import auth from './routes/auth';
import manuscripts from './routes/manuscripts';
import reviews from './routes/reviews';
import decisions from './routes/decisions';
import recommendations from './routes/recommendations';
import policies from './routes/policies';
import rag from './routes/rag';
import precheck from './routes/precheck';
import authorAsk from './routes/author-ask';
import reviewTask from './routes/review-task';
import agentHarness from './routes/agent-harness';
import agent from './routes/agent';
import mcp from './routes/mcp';
import dashboard from './routes/dashboard';
import { sessionMiddleware } from './middleware/session';
import type { AppEnv, Env } from './types';
import { handleAgentQueue } from './lib/agent/queue';

const app = new Hono<AppEnv>();

const WEB_ORIGINS = [
  'https://petsmetrics.com',
  'https://www.petsmetrics.com',
  'https://petsmetrics.pages.dev',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

app.use(
  '/api/*',
  cors({
    origin: (origin) => {
      if (!origin) return undefined;
      if (WEB_ORIGINS.includes(origin) || origin.endsWith('.petsmetrics.pages.dev')) {
        return origin;
      }
      return undefined;
    },
    credentials: true,
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: [
      'Content-Type',
      'Authorization',
      'Accept',
      'Mcp-Session-Id',
      'Mcp-Protocol-Version',
    ],
    maxAge: 86400,
  }),
);

app.use('/api/*', sessionMiddleware);

app.get('/api/health', (c) =>
  c.json({ ok: true, service: 'future-vertex', time: new Date().toISOString() }),
);

app.route('/api/auth', auth);
app.route('/api', manuscripts);
app.route('/api', reviews);
app.route('/api', decisions);
app.route('/api', recommendations);
app.route('/api', policies);
app.route('/api', rag);
app.route('/api', precheck);
app.route('/api', authorAsk);
app.route('/api', reviewTask);
app.route('/api', agentHarness);
app.route('/api', agent);
app.route('/api', mcp);
app.route('/api', dashboard);

app.onError((err, c) => {
  if (err instanceof HTTPException) {
    return c.json({ error: err.message || 'request_failed' }, err.status);
  }
  console.error(err);
  return c.json({ error: 'internal_error' }, 500);
});

app.all('*', (c) => {
  const path = new URL(c.req.url).pathname;
  if (path.startsWith('/api')) return c.json({ error: 'not_found' }, 404);
  if (!c.env.ASSETS) return c.text('Not Found', 404);
  return c.env.ASSETS.fetch(c.req.raw);
});

export default {
  fetch: (request: Request, env: Env, ctx: ExecutionContext) => app.fetch(request, env, ctx),
  queue: handleAgentQueue,
};
