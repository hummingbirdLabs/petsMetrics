import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import auth from './routes/auth';
import manuscripts from './routes/manuscripts';
import reviews from './routes/reviews';
import decisions from './routes/decisions';
import recommendations from './routes/recommendations';
import policies from './routes/policies';
import rag from './routes/rag';
import precheck from './routes/precheck';
import agent from './routes/agent';
import dashboard from './routes/dashboard';
import { sessionMiddleware } from './middleware/session';
import type { AppEnv } from './types';

const app = new Hono<AppEnv>();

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
app.route('/api', agent);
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

export default app;
