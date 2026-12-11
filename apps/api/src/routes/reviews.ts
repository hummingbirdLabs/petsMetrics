import { Hono } from 'hono';
import type { ManuscriptStatus, Recommendation, ReviewStatus } from '@vertex/shared';
import type { AppEnv } from '../types';
import { isEditorRole, roleInTenant } from '../lib/session';
import { recordActivity } from '../lib/activity';
import { requireTenantAccess, requireUser } from '../middleware/session';

const reviews = new Hono<AppEnv>();

const RECOMMENDATIONS: Recommendation[] = ['accept', 'minor_revision', 'major_revision', 'reject'];

const RECOMMENDATION_LABEL: Record<Recommendation, string> = {
  accept: 'accept',
  minor_revision: 'minor revision',
  major_revision: 'major revision',
  reject: 'reject',
};

interface ReviewerRow {
  id: string;
  name: string;
  title: string | null;
  affiliation: string | null;
  active: number;
}

interface ReviewContextRow {
  id: string;
  reviewer_id: string;
  status: ReviewStatus;
  manuscript_id: string;
  tenant_id: string;
  code: string;
  manuscript_status: ManuscriptStatus;
}

async function maybeCompleteReviews(
  db: D1Database,
  row: ReviewContextRow,
  actorId: string,
): Promise<void> {
  const pending = await db
    .prepare("SELECT COUNT(*) AS n FROM reviews WHERE manuscript_id = ? AND status IN ('invited', 'accepted')")
    .bind(row.manuscript_id)
    .first<{ n: number }>();
  if ((pending?.n ?? 0) > 0) return;

  const completed = await db
    .prepare("SELECT COUNT(*) AS n FROM reviews WHERE manuscript_id = ? AND status = 'completed'")
    .bind(row.manuscript_id)
    .first<{ n: number }>();
  if ((completed?.n ?? 0) === 0) return;

  const manuscript = await db
    .prepare('SELECT status FROM manuscripts WHERE id = ?')
    .bind(row.manuscript_id)
    .first<{ status: ManuscriptStatus }>();
  if (manuscript?.status !== 'under_review') return;

  const now = new Date().toISOString();
  await db
    .prepare("UPDATE manuscripts SET status = 'reviews_complete', updated_at = ? WHERE id = ?")
    .bind(now, row.manuscript_id)
    .run();

  await recordActivity(db, {
    tenantId: row.tenant_id,
    manuscriptId: row.manuscript_id,
    actorId,
    type: 'review_completed',
    message: `All peer reviews for ${row.code} are complete. Ready for an editorial decision.`,
    createdAt: now,
  });
}

reviews.get('/reviewers', async (c) => {
  const tenantId = c.req.query('tenantId');
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  const role = requireTenantAccess(c, tenantId);
  if (!isEditorRole(role)) return c.json({ error: 'forbidden' }, 403);

  const manuscriptId = c.req.query('manuscriptId');
  const params: unknown[] = [tenantId, tenantId];
  let exclude = '';
  if (manuscriptId) {
    exclude =
      'AND NOT EXISTS (SELECT 1 FROM reviews rx WHERE rx.manuscript_id = ? AND rx.reviewer_id = u.id)';
    params.push(manuscriptId);
  }

  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.title, u.affiliation,
       (SELECT COUNT(*) FROM reviews r
        JOIN manuscripts m ON m.id = r.manuscript_id
        WHERE r.reviewer_id = u.id AND m.tenant_id = ? AND r.status IN ('invited', 'accepted')) AS active
     FROM users u
     JOIN memberships mem ON mem.user_id = u.id
     WHERE mem.tenant_id = ? AND mem.role = 'reviewer'
     ${exclude}
     GROUP BY u.id, u.name, u.title, u.affiliation
     ORDER BY active ASC, u.name ASC`,
  )
    .bind(...params)
    .all<ReviewerRow>();

  return c.json({ reviewers: rows.results });
});

reviews.post('/manuscripts/:id/reviews', async (c) => {
  const user = requireUser(c);
  const manuscriptId = c.req.param('id');
  const body = (await c.req.json().catch(() => null)) as
    | { reviewerId?: string; dueDate?: string }
    | null;
  const reviewerId = body?.reviewerId?.trim();
  if (!reviewerId) return c.json({ error: 'missing_reviewer' }, 400);

  const manuscript = await c.env.DB.prepare(
    'SELECT id, tenant_id, code, status FROM manuscripts WHERE id = ?',
  )
    .bind(manuscriptId)
    .first<{ id: string; tenant_id: string; code: string; status: ManuscriptStatus }>();
  if (!manuscript) return c.json({ error: 'not_found' }, 404);

  const role = roleInTenant(user, manuscript.tenant_id);
  if (!isEditorRole(role)) return c.json({ error: 'forbidden' }, 403);
  if (manuscript.status !== 'submitted' && manuscript.status !== 'under_review') {
    return c.json({ error: 'invalid_state' }, 409);
  }

  const reviewer = await c.env.DB.prepare(
    `SELECT u.id, u.name
     FROM users u
     JOIN memberships m ON m.user_id = u.id
     WHERE u.id = ? AND m.tenant_id = ? AND m.role = 'reviewer'
     LIMIT 1`,
  )
    .bind(reviewerId, manuscript.tenant_id)
    .first<{ id: string; name: string }>();
  if (!reviewer) return c.json({ error: 'invalid_reviewer' }, 400);

  const existing = await c.env.DB.prepare(
    "SELECT id FROM reviews WHERE manuscript_id = ? AND reviewer_id = ? AND status IN ('invited', 'accepted', 'completed')",
  )
    .bind(manuscriptId, reviewerId)
    .first<{ id: string }>();
  if (existing) return c.json({ error: 'already_invited' }, 409);

  const now = new Date().toISOString();
  const dueDate = body?.dueDate?.trim() || null;

  await c.env.DB.prepare(
    `INSERT INTO reviews (id, manuscript_id, reviewer_id, status, due_date, invited_at)
     VALUES (?, ?, ?, 'invited', ?, ?)`,
  )
    .bind(crypto.randomUUID(), manuscriptId, reviewerId, dueDate, now)
    .run();

  await c.env.DB.prepare(
    `UPDATE manuscripts
     SET status = CASE WHEN status = 'submitted' THEN 'under_review' ELSE status END,
         updated_at = ?
     WHERE id = ?`,
  )
    .bind(now, manuscriptId)
    .run();

  await recordActivity(c.env.DB, {
    tenantId: manuscript.tenant_id,
    manuscriptId,
    actorId: user.id,
    type: 'review_invited',
    message: `Review invitation sent to ${reviewer.name}.`,
    createdAt: now,
  });

  return c.json({ ok: true });
});

reviews.patch('/reviews/:id', async (c) => {
  const user = requireUser(c);
  const reviewId = c.req.param('id');
  const body = (await c.req.json().catch(() => null)) as
    | { action?: string; recommendation?: string; comments?: string; confidentialNote?: string }
    | null;

  const row = await c.env.DB.prepare(
    `SELECT r.id, r.reviewer_id, r.status, r.manuscript_id,
            m.tenant_id, m.code, m.status AS manuscript_status
     FROM reviews r
     JOIN manuscripts m ON m.id = r.manuscript_id
     WHERE r.id = ?`,
  )
    .bind(reviewId)
    .first<ReviewContextRow>();
  if (!row) return c.json({ error: 'not_found' }, 404);
  if (row.reviewer_id !== user.id) return c.json({ error: 'forbidden' }, 403);

  const now = new Date().toISOString();
  const action = body?.action;

  if (action === 'accept') {
    if (row.status !== 'invited') return c.json({ error: 'invalid_state' }, 409);
    await c.env.DB.prepare("UPDATE reviews SET status = 'accepted' WHERE id = ?").bind(reviewId).run();
    await c.env.DB.prepare('UPDATE manuscripts SET updated_at = ? WHERE id = ?')
      .bind(now, row.manuscript_id)
      .run();
    await recordActivity(c.env.DB, {
      tenantId: row.tenant_id,
      manuscriptId: row.manuscript_id,
      actorId: user.id,
      type: 'review_accepted',
      message: 'Review invitation accepted.',
      createdAt: now,
    });
    return c.json({ ok: true });
  }

  if (action === 'decline') {
    if (row.status !== 'invited' && row.status !== 'accepted') {
      return c.json({ error: 'invalid_state' }, 409);
    }
    await c.env.DB.prepare("UPDATE reviews SET status = 'declined' WHERE id = ?").bind(reviewId).run();
    await c.env.DB.prepare('UPDATE manuscripts SET updated_at = ? WHERE id = ?')
      .bind(now, row.manuscript_id)
      .run();
    await recordActivity(c.env.DB, {
      tenantId: row.tenant_id,
      manuscriptId: row.manuscript_id,
      actorId: user.id,
      type: 'review_declined',
      message: 'Review invitation declined.',
      createdAt: now,
    });
    await maybeCompleteReviews(c.env.DB, row, user.id);
    return c.json({ ok: true });
  }

  if (action === 'submit') {
    if (row.status !== 'accepted') return c.json({ error: 'invalid_state' }, 409);
    const recommendation = body?.recommendation as Recommendation;
    if (!RECOMMENDATIONS.includes(recommendation)) {
      return c.json({ error: 'invalid_recommendation' }, 400);
    }
    const comments = body?.comments?.trim() ?? '';
    if (comments.length < 10 || comments.length > 10000) {
      return c.json({ error: 'invalid_comments' }, 400);
    }
    const confidentialNote = body?.confidentialNote?.trim() || null;

    await c.env.DB.prepare(
      `UPDATE reviews
       SET status = 'completed', recommendation = ?, comments = ?, confidential_note = ?, completed_at = ?
       WHERE id = ?`,
    )
      .bind(recommendation, comments, confidentialNote, now, reviewId)
      .run();

    await c.env.DB.prepare('UPDATE manuscripts SET updated_at = ? WHERE id = ?')
      .bind(now, row.manuscript_id)
      .run();

    await recordActivity(c.env.DB, {
      tenantId: row.tenant_id,
      manuscriptId: row.manuscript_id,
      actorId: user.id,
      type: 'review_completed',
      message: `A review for ${row.code} was completed with a ${RECOMMENDATION_LABEL[recommendation]} recommendation.`,
      createdAt: now,
    });

    await maybeCompleteReviews(c.env.DB, row, user.id);
    return c.json({ ok: true });
  }

  return c.json({ error: 'invalid_action' }, 400);
});

export default reviews;
