import { Hono } from 'hono';
import type {
  ActivityItem,
  ArticleType,
  DecisionItem,
  ManuscriptStatus,
  Recommendation,
  ReviewItem,
  ReviewStatus,
} from '@vertex/shared';
import { MANUSCRIPT_STATUSES } from '@vertex/shared';
import type { AppEnv } from '../types';
import { roleInTenant } from '../lib/session';
import { mapDetail, mapSummary, SUMMARY_COLUMNS } from '../lib/manuscripts';
import type { ManuscriptDetailRow, ManuscriptListRow } from '../lib/manuscripts';
import { recordActivity } from '../lib/activity';
import { requireTenantAccess, requireUser } from '../middleware/session';

const manuscripts = new Hono<AppEnv>();

const ARTICLE_TYPES: ArticleType[] = ['research', 'review', 'letter', 'data'];

interface ReviewRow {
  id: string;
  reviewer_id: string;
  reviewer_name: string;
  reviewer_affiliation: string | null;
  status: ReviewStatus;
  recommendation: Recommendation | null;
  comments: string | null;
  confidential_note: string | null;
  due_date: string | null;
  invited_at: string;
  completed_at: string | null;
}

interface DecisionRow {
  id: string;
  decision: Recommendation;
  letter: string | null;
  editor_name: string;
  created_at: string;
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

manuscripts.get('/manuscripts', async (c) => {
  const user = requireUser(c);
  const tenantId = c.req.query('tenantId');
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  const role = requireTenantAccess(c, tenantId);
  const journalId = c.req.query('journalId');
  const status = c.req.query('status');
  const query = c.req.query('q')?.trim();

  const conditions = ['m.tenant_id = ?'];
  const params: unknown[] = [tenantId];

  if (journalId) {
    conditions.push('m.journal_id = ?');
    params.push(journalId);
  }

  if (status) {
    if (!MANUSCRIPT_STATUSES.includes(status as ManuscriptStatus)) {
      return c.json({ error: 'invalid_status' }, 400);
    }
    conditions.push('m.status = ?');
    params.push(status);
  }

  if (query) {
    conditions.push('(m.title LIKE ? OR m.code LIKE ? OR m.abstract LIKE ?)');
    const like = `%${query}%`;
    params.push(like, like, like);
  }

  if (role === 'author') {
    conditions.push('m.author_id = ?');
    params.push(user.id);
  } else if (role === 'reviewer') {
    conditions.push('EXISTS (SELECT 1 FROM reviews rv WHERE rv.manuscript_id = m.id AND rv.reviewer_id = ?)');
    params.push(user.id);
  }

  const rows = await c.env.DB.prepare(
    `SELECT ${SUMMARY_COLUMNS}
     FROM manuscripts m
     JOIN journals j ON j.id = m.journal_id
     JOIN users u ON u.id = m.author_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY m.updated_at DESC
     LIMIT 100`,
  )
    .bind(...params)
    .all<ManuscriptListRow>();

  return c.json({ manuscripts: rows.results.map(mapSummary) });
});

manuscripts.get('/manuscripts/:id', async (c) => {
  const user = requireUser(c);
  const id = c.req.param('id');

  const row = await c.env.DB.prepare(
    `SELECT ${SUMMARY_COLUMNS},
       m.tenant_id, m.abstract, m.keywords, m.cover_letter, m.doi, m.volume, m.issue, m.pages,
       j.field AS journal_field, u.affiliation AS author_affiliation
     FROM manuscripts m
     JOIN journals j ON j.id = m.journal_id
     JOIN users u ON u.id = m.author_id
     WHERE m.id = ?`,
  )
    .bind(id)
    .first<ManuscriptDetailRow>();

  if (!row) return c.json({ error: 'not_found' }, 404);

  const role = roleInTenant(user, row.tenant_id);
  if (!role) return c.json({ error: 'forbidden' }, 403);

  const isEditor = role === 'editor' || role === 'owner' || role === 'platform_admin';
  const isAuthor = row.author_id === user.id;

  let isAssignedReviewer = false;
  if (!isEditor && !isAuthor) {
    const assignment = await c.env.DB.prepare(
      'SELECT 1 AS ok FROM reviews WHERE manuscript_id = ? AND reviewer_id = ? LIMIT 1',
    )
      .bind(row.id, user.id)
      .first<{ ok: number }>();
    isAssignedReviewer = Boolean(assignment);
  }

  if (!isEditor && !isAuthor && !isAssignedReviewer) {
    return c.json({ error: 'forbidden' }, 403);
  }

  const reviewRows = await c.env.DB.prepare(
    `SELECT r.id, r.reviewer_id, r.status, r.recommendation, r.comments, r.confidential_note,
            r.due_date, r.invited_at, r.completed_at,
            u.name AS reviewer_name, u.affiliation AS reviewer_affiliation
     FROM reviews r
     JOIN users u ON u.id = r.reviewer_id
     WHERE r.manuscript_id = ?
     ORDER BY r.invited_at ASC`,
  )
    .bind(row.id)
    .all<ReviewRow>();

  const reviews: ReviewItem[] = reviewRows.results.map((review) => ({
    id: review.id,
    reviewerName: isEditor ? review.reviewer_name : null,
    reviewerAffiliation: isEditor ? review.reviewer_affiliation : null,
    anonymous: !isEditor,
    status: review.status,
    recommendation: review.recommendation,
    comments: review.comments,
    confidentialNote: isEditor ? review.confidential_note : null,
    dueDate: review.due_date,
    invitedAt: review.invited_at,
    completedAt: review.completed_at,
  }));

  const decisionRows = await c.env.DB.prepare(
    `SELECT d.id, d.decision, d.letter, d.created_at, u.name AS editor_name
     FROM decisions d
     JOIN users u ON u.id = d.editor_id
     WHERE d.manuscript_id = ?
     ORDER BY d.created_at DESC`,
  )
    .bind(row.id)
    .all<DecisionRow>();

  const decisions: DecisionItem[] = decisionRows.results.map((decision) => ({
    id: decision.id,
    decision: decision.decision,
    letter: decision.letter,
    editorName: decision.editor_name,
    createdAt: decision.created_at,
  }));

  const activityRows = await c.env.DB.prepare(
    `SELECT a.id, a.type, a.message, a.created_at, a.manuscript_id,
            m.code AS manuscript_code, u.name AS actor_name
     FROM activities a
     LEFT JOIN manuscripts m ON m.id = a.manuscript_id
     LEFT JOIN users u ON u.id = a.actor_id
     WHERE a.manuscript_id = ?
     ORDER BY a.created_at DESC`,
  )
    .bind(row.id)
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

  const reviewsCompleted = reviews.filter((review) => review.status === 'completed').length;
  const myReview = reviewRows.results.find((review) => review.reviewer_id === user.id) ?? null;
  const fullTextRow = await c.env.DB.prepare(
    'SELECT 1 AS ok FROM manuscript_text WHERE manuscript_id = ?',
  )
    .bind(row.id)
    .first<{ ok: number }>();

  return c.json({
    manuscript: mapDetail({ ...row, review_count: reviews.length, reviews_completed: reviewsCompleted }),
    reviews,
    decisions,
    activities,
    hasFullText: Boolean(fullTextRow),
    permissions: {
      viewerRole: role,
      canSeeReviewerNames: isEditor,
      canDecide: isEditor,
      canInviteReviewers: isEditor,
      canPrecheck: isEditor || Boolean(myReview && myReview.status !== 'declined'),
      myReviewId: myReview?.id ?? null,
      myReviewStatus: myReview?.status ?? null,
    },
  });
});

interface CreateManuscriptBody {
  tenantId?: string;
  journalId?: string;
  title?: string;
  abstract?: string;
  keywords?: string;
  articleType?: string;
  coverLetter?: string;
  fullText?: string;
  fullTextSource?: string;
  fileName?: string;
}

manuscripts.post('/manuscripts', async (c) => {
  const user = requireUser(c);
  const body = (await c.req.json().catch(() => null)) as CreateManuscriptBody | null;
  if (!body) return c.json({ error: 'invalid_body' }, 400);

  const tenantId = body.tenantId?.trim();
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  const role = requireTenantAccess(c, tenantId);
  if (role !== 'author') return c.json({ error: 'forbidden' }, 403);

  const journalId = body.journalId?.trim();
  const title = body.title?.trim() ?? '';
  const abstract = body.abstract?.trim() ?? '';
  const articleType = (body.articleType ?? 'research') as ArticleType;

  if (
    !journalId ||
    title.length < 5 ||
    title.length > 300 ||
    abstract.length < 20 ||
    abstract.length > 10000
  ) {
    return c.json({ error: 'invalid_submission' }, 400);
  }
  if (!ARTICLE_TYPES.includes(articleType)) {
    return c.json({ error: 'invalid_article_type' }, 400);
  }

  const journal = await c.env.DB.prepare(
    'SELECT id, code_prefix FROM journals WHERE id = ? AND tenant_id = ?',
  )
    .bind(journalId, tenantId)
    .first<{ id: string; code_prefix: string }>();
  if (!journal) return c.json({ error: 'invalid_journal' }, 400);

  const keywords = (body.keywords ?? '')
    .split(/[;,，；]/)
    .map((keyword) => keyword.trim())
    .filter(Boolean)
    .slice(0, 8)
    .join('; ');
  const coverLetter = body.coverLetter?.trim() || null;
  if (coverLetter && coverLetter.length > 5000) {
    return c.json({ error: 'cover_letter_too_long' }, 400);
  }

  const fullText = body.fullText?.trim() ?? '';
  const fullTextSource = body.fullTextSource?.trim().toLowerCase();
  const fileName = body.fileName?.trim() ?? '';
  const isPdf = fullTextSource === 'pdf' && /\.pdf$/i.test(fileName);

  if (!fullText || !isPdf) {
    return c.json({ error: 'pdf_required' }, 400);
  }
  if (fullText.length > 200_000) {
    return c.json({ error: 'full_text_too_long' }, 400);
  }

  const now = new Date().toISOString();
  const year = new Date().getUTCFullYear();
  const prefix = journal.code_prefix || 'MS';
  const last = await c.env.DB.prepare(
    'SELECT code FROM manuscripts WHERE journal_id = ? AND code LIKE ? ORDER BY code DESC LIMIT 1',
  )
    .bind(journalId, `${prefix}-${year}-%`)
    .first<{ code: string }>();
  const lastSeq = last ? Number(last.code.split('-').pop()) : 0;
  const nextSeq = Number.isFinite(lastSeq) ? lastSeq + 1 : 1;
  const code = `${prefix}-${year}-${String(nextSeq).padStart(3, '0')}`;
  const id = crypto.randomUUID();

  const statements = [
    c.env.DB.prepare(
      `INSERT INTO manuscripts
         (id, tenant_id, journal_id, author_id, code, title, abstract, keywords, article_type,
          status, cover_letter, submitted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?, ?)`,
    ).bind(id, tenantId, journalId, user.id, code, title, abstract, keywords, articleType, coverLetter, now, now, now),
    c.env.DB.prepare(
      `INSERT INTO manuscript_text
         (manuscript_id, tenant_id, content, char_count, source_type, source_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'pdf', ?, ?, ?)`,
    ).bind(id, tenantId, fullText, fullText.length, fileName, now, now),
  ];

  await c.env.DB.batch(statements);

  await recordActivity(c.env.DB, {
    tenantId,
    manuscriptId: id,
    actorId: user.id,
    type: 'submitted',
    message: `Manuscript ${code} submitted by ${user.name}.`,
    createdAt: now,
  });

  return c.json({ id, code }, 201);
});

export default manuscripts;
