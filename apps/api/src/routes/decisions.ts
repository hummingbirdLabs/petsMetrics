import { Hono } from 'hono';
import type { ManuscriptStatus, Recommendation } from '@vertex/shared';
import type { AppEnv } from '../types';
import { isEditorRole, roleInTenant } from '../lib/session';
import { recordActivity } from '../lib/activity';
import { requireUser } from '../middleware/session';

const decisions = new Hono<AppEnv>();

const DECISIONS: Recommendation[] = ['accept', 'minor_revision', 'major_revision', 'reject'];

const DECISION_LABEL: Record<Recommendation, string> = {
  accept: 'accepted',
  minor_revision: 'minor revision requested',
  major_revision: 'major revision requested',
  reject: 'rejected',
};

const NEXT_STATUS: Record<Recommendation, ManuscriptStatus> = {
  accept: 'accepted',
  minor_revision: 'revision_requested',
  major_revision: 'revision_requested',
  reject: 'rejected',
};

const ALLOWED_STATUSES: ManuscriptStatus[] = [
  'submitted',
  'under_review',
  'reviews_complete',
  'revision_requested',
];

decisions.post('/manuscripts/:id/decisions', async (c) => {
  const user = requireUser(c);
  const manuscriptId = c.req.param('id');
  const body = (await c.req.json().catch(() => null)) as
    | { decision?: string; letter?: string }
    | null;

  const decision = body?.decision as Recommendation;
  if (!DECISIONS.includes(decision)) return c.json({ error: 'invalid_decision' }, 400);

  const manuscript = await c.env.DB.prepare(
    'SELECT id, tenant_id, code, status FROM manuscripts WHERE id = ?',
  )
    .bind(manuscriptId)
    .first<{ id: string; tenant_id: string; code: string; status: ManuscriptStatus }>();
  if (!manuscript) return c.json({ error: 'not_found' }, 404);

  const role = roleInTenant(user, manuscript.tenant_id);
  if (!isEditorRole(role)) return c.json({ error: 'forbidden' }, 403);
  if (!ALLOWED_STATUSES.includes(manuscript.status)) {
    return c.json({ error: 'invalid_state' }, 409);
  }

  const letter = body?.letter?.trim() || null;
  if (letter && letter.length > 10000) {
    return c.json({ error: 'letter_too_long' }, 400);
  }

  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO decisions (id, manuscript_id, editor_id, decision, letter, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(crypto.randomUUID(), manuscriptId, user.id, decision, letter, now)
    .run();

  await c.env.DB.prepare(
    'UPDATE manuscripts SET status = ?, decided_at = ?, updated_at = ? WHERE id = ?',
  )
    .bind(NEXT_STATUS[decision], now, now, manuscriptId)
    .run();

  await recordActivity(c.env.DB, {
    tenantId: manuscript.tenant_id,
    manuscriptId,
    actorId: user.id,
    type: 'decision',
    message: `Editorial decision issued for ${manuscript.code}: ${DECISION_LABEL[decision]}.`,
    createdAt: now,
  });

  return c.json({ ok: true });
});

export default decisions;
