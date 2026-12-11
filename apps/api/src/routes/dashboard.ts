import { Hono } from 'hono';
import type {
  ActivityItem,
  DashboardData,
  ManuscriptStatus,
  ReviewerLoad,
} from '@vertex/shared';
import type { AppEnv } from '../types';
import { SUMMARY_COLUMNS, mapSummary } from '../lib/manuscripts';
import type { ManuscriptListRow } from '../lib/manuscripts';
import { requireTenantAccess, requireUser } from '../middleware/session';

const dashboard = new Hono<AppEnv>();

interface CountRow {
  status: ManuscriptStatus;
  n: number;
}

interface ActivityRow {
  id: string;
  type: string;
  message: string;
  created_at: string;
  manuscript_id: string | null;
  manuscript_code: string | null;
  actor_name: string | null;
}

interface ReviewerRow {
  id: string;
  name: string;
  affiliation: string | null;
  active: number;
}

dashboard.get('/dashboard', async (c) => {
  const user = requireUser(c);
  const tenantId = c.req.query('tenantId');
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  const role = requireTenantAccess(c, tenantId);
  const journalId = c.req.query('journalId');

  const scope: DashboardData['scope'] =
    role === 'editor' || role === 'owner' || role === 'platform_admin'
      ? 'editor'
      : role === 'reviewer'
        ? 'reviewer'
        : 'author';

  const conditions = ['m.tenant_id = ?'];
  const params: unknown[] = [tenantId];

  if (journalId) {
    conditions.push('m.journal_id = ?');
    params.push(journalId);
  }

  if (scope === 'author') {
    conditions.push('m.author_id = ?');
    params.push(user.id);
  } else if (scope === 'reviewer') {
    conditions.push(
      'EXISTS (SELECT 1 FROM reviews rv WHERE rv.manuscript_id = m.id AND rv.reviewer_id = ?)',
    );
    params.push(user.id);
  }

  const where = conditions.join(' AND ');

  const countRows = await c.env.DB.prepare(
    `SELECT m.status AS status, COUNT(*) AS n FROM manuscripts m WHERE ${where} GROUP BY m.status`,
  )
    .bind(...params)
    .all<CountRow>();

  const counts: Partial<Record<ManuscriptStatus, number>> = {};
  let total = 0;
  for (const row of countRows.results) {
    counts[row.status] = row.n;
    total += row.n;
  }

  const turnaround = await c.env.DB.prepare(
    `SELECT AVG(julianday(m.published_at) - julianday(m.submitted_at)) AS days
     FROM manuscripts m
     WHERE ${where} AND m.published_at IS NOT NULL`,
  )
    .bind(...params)
    .first<{ days: number | null }>();

  const recentRows = await c.env.DB.prepare(
    `SELECT ${SUMMARY_COLUMNS}
     FROM manuscripts m
     JOIN journals j ON j.id = m.journal_id
     JOIN users u ON u.id = m.author_id
     WHERE ${where}
     ORDER BY m.updated_at DESC
     LIMIT 6`,
  )
    .bind(...params)
    .all<ManuscriptListRow>();

  const activityConditions = ['a.tenant_id = ?'];
  const activityParams: unknown[] = [tenantId];

  if (journalId) {
    activityConditions.push('m.journal_id = ?');
    activityParams.push(journalId);
  }
  if (scope === 'author') {
    activityConditions.push('m.author_id = ?');
    activityParams.push(user.id);
  } else if (scope === 'reviewer') {
    activityConditions.push(
      'EXISTS (SELECT 1 FROM reviews rv WHERE rv.manuscript_id = m.id AND rv.reviewer_id = ?)',
    );
    activityParams.push(user.id);
  }

  const activityRows = await c.env.DB.prepare(
    `SELECT a.id, a.type, a.message, a.created_at, a.manuscript_id,
            m.code AS manuscript_code, u.name AS actor_name
     FROM activities a
     LEFT JOIN manuscripts m ON m.id = a.manuscript_id
     LEFT JOIN users u ON u.id = a.actor_id
     WHERE ${activityConditions.join(' AND ')}
     ORDER BY a.created_at DESC
     LIMIT 8`,
  )
    .bind(...activityParams)
    .all<ActivityRow>();

  const activities: ActivityItem[] = activityRows.results.map((activity) => ({
    id: activity.id,
    type: activity.type,
    message: activity.message,
    createdAt: activity.created_at,
    manuscriptId: activity.manuscript_id,
    manuscriptCode: activity.manuscript_code,
    actorName: activity.actor_name,
  }));

  let reviewers: ReviewerLoad[] = [];
  if (scope === 'editor') {
    const reviewerConditions = [
      'm.tenant_id = ?',
      "r.status IN ('invited', 'accepted')",
    ];
    const reviewerParams: unknown[] = [tenantId];
    if (journalId) {
      reviewerConditions.push('m.journal_id = ?');
      reviewerParams.push(journalId);
    }

    const reviewerRows = await c.env.DB.prepare(
      `SELECT u.id, u.name, u.affiliation, COUNT(r.id) AS active
       FROM reviews r
       JOIN users u ON u.id = r.reviewer_id
       JOIN manuscripts m ON m.id = r.manuscript_id
       WHERE ${reviewerConditions.join(' AND ')}
       GROUP BY u.id, u.name, u.affiliation
       ORDER BY active DESC, u.name ASC
       LIMIT 6`,
    )
      .bind(...reviewerParams)
      .all<ReviewerRow>();

    reviewers = reviewerRows.results.map((reviewer) => ({
      id: reviewer.id,
      name: reviewer.name,
      affiliation: reviewer.affiliation,
      active: reviewer.active,
    }));
  }

  const data: DashboardData = {
    scope,
    counts,
    total,
    inReview: (counts.under_review ?? 0) + (counts.reviews_complete ?? 0),
    accepted: (counts.accepted ?? 0) + (counts.published ?? 0),
    avgTurnaroundDays: turnaround?.days != null ? Math.round(turnaround.days) : null,
    recent: recentRows.results.map(mapSummary),
    activity: activities,
    reviewers,
  };

  return c.json(data);
});

export default dashboard;
