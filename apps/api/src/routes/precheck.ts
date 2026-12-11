import { Hono } from 'hono';
import type { PrecheckResponse } from '@vertex/shared';
import type { AppEnv } from '../types';
import { isEditorRole, roleInTenant } from '../lib/session';
import { requireUser } from '../middleware/session';
import { createModelRouter } from '../lib/harness/model-router';
import { analyzeManuscript, toPrecheckResponse } from '../lib/precheck';

const precheck = new Hono<AppEnv>();

type Focus = 'summary' | 'style' | 'both';

interface ManuscriptRow {
  id: string;
  tenant_id: string;
  code: string;
  status: string;
}

async function authorizeManuscript(
  c: Parameters<typeof requireUser>[0],
  manuscriptId: string,
): Promise<
  | { ok: true; manuscript: ManuscriptRow; role: string; isEditor: boolean }
  | { ok: false; status: 403 | 404; error: string }
> {
  const user = requireUser(c);
  const manuscript = await c.env.DB.prepare(
    'SELECT id, tenant_id, code, status FROM manuscripts WHERE id = ?',
  )
    .bind(manuscriptId)
    .first<ManuscriptRow>();

  if (!manuscript) return { ok: false, status: 404, error: 'not_found' };

  const role = roleInTenant(user, manuscript.tenant_id);
  if (!role) return { ok: false, status: 403, error: 'forbidden' };

  if (isEditorRole(role)) {
    return { ok: true, manuscript, role, isEditor: true };
  }

  const assignment = await c.env.DB.prepare(
    "SELECT 1 AS ok FROM reviews WHERE manuscript_id = ? AND reviewer_id = ? AND status IN ('invited', 'accepted', 'completed') LIMIT 1",
  )
    .bind(manuscriptId, user.id)
    .first<{ ok: number }>();

  if (!assignment) return { ok: false, status: 403, error: 'forbidden' };
  return { ok: true, manuscript, role, isEditor: false };
}

precheck.post('/manuscripts/:id/precheck', async (c) => {
  const user = requireUser(c);
  const manuscriptId = c.req.param('id');
  const body = (await c.req.json().catch(() => null)) as { focus?: string } | null;
  const focus: Focus =
    body?.focus === 'summary' || body?.focus === 'style' || body?.focus === 'both'
      ? body.focus
      : 'both';

  const authorized = await authorizeManuscript(c, manuscriptId);
  if (!authorized.ok) return c.json({ error: authorized.error }, authorized.status);

  const fileRow = await c.env.DB.prepare(
    `SELECT text_key
     FROM manuscript_files
     WHERE manuscript_id = ? AND tenant_id = ?
     ORDER BY version DESC, created_at DESC
     LIMIT 1`,
  )
    .bind(manuscriptId, authorized.manuscript.tenant_id)
    .first<{ text_key: string | null }>();

  let content: string | null = null;
  if (fileRow?.text_key) {
    const object = await c.env.MANUSCRIPTS.get(fileRow.text_key);
    if (object) content = await object.text();
  }

  if (!content) {
    const fullText = await c.env.DB.prepare(
      'SELECT content FROM manuscript_text WHERE manuscript_id = ? AND tenant_id = ?',
    )
      .bind(manuscriptId, authorized.manuscript.tenant_id)
      .first<{ content: string }>();
    content = fullText?.content ?? null;
  }

  if (!content) return c.json({ error: 'full_text_missing' }, 409);

  const started = Date.now();
  const analysis = await analyzeManuscript(content, focus, createModelRouter(c.env));
  const runId = crypto.randomUUID();

  try {
    await c.env.DB.prepare(
      `INSERT INTO precheck_runs
         (id, tenant_id, manuscript_id, actor_id, actor_role, focus, mode, model, verdict, summary,
          signals_json, stats_json, latency_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        runId,
        authorized.manuscript.tenant_id,
        manuscriptId,
        user.id,
        authorized.role,
        focus,
        analysis.mode,
        analysis.model,
        analysis.verdict,
        analysis.summary,
        JSON.stringify(analysis.signals),
        JSON.stringify(analysis.stats),
        Date.now() - started,
        new Date().toISOString(),
      )
      .run();
  } catch (error) {
    console.error('precheck audit write failed', error);
  }

  const response: PrecheckResponse = toPrecheckResponse(analysis, focus, runId);
  return c.json(response);
});

precheck.get('/manuscripts/:id/prechecks', async (c) => {
  const manuscriptId = c.req.param('id');
  const authorized = await authorizeManuscript(c, manuscriptId);
  if (!authorized.ok) return c.json({ error: authorized.error }, authorized.status);

  const rows = await c.env.DB.prepare(
    `SELECT id, focus, mode, model, verdict, summary, latency_ms, created_at, actor_id
     FROM precheck_runs
     WHERE manuscript_id = ? AND tenant_id = ?
     ORDER BY created_at DESC
     LIMIT 10`,
  )
    .bind(manuscriptId, authorized.manuscript.tenant_id)
    .all<{
      id: string;
      focus: string;
      mode: string;
      model: string | null;
      verdict: string | null;
      summary: string | null;
      latency_ms: number | null;
      created_at: string;
      actor_id: string | null;
    }>();

  return c.json({ runs: rows.results });
});

export default precheck;
