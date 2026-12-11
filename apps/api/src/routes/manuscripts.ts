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
import { isEditorRole, roleInTenant } from '../lib/session';
import { mapDetail, mapSummary, SUMMARY_COLUMNS } from '../lib/manuscripts';
import type { ManuscriptDetailRow, ManuscriptListRow } from '../lib/manuscripts';
import { recordActivity } from '../lib/activity';
import { extractPdfText } from '../lib/pdf';
import { verifyReferences } from '../lib/crossref';
import { loadManuscriptText } from '../lib/fulltext';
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
  const fileRow = await c.env.DB.prepare(
    `SELECT file_name, size, version, text_key, parse_status, parse_error
     FROM manuscript_files
     WHERE manuscript_id = ? AND tenant_id = ?
     ORDER BY version DESC, created_at DESC
     LIMIT 1`,
  )
    .bind(row.id, row.tenant_id)
    .first<{
      file_name: string;
      size: number;
      version: number;
      text_key: string | null;
      parse_status: string;
      parse_error: string | null;
    }>();

  return c.json({
    manuscript: mapDetail({ ...row, review_count: reviews.length, reviews_completed: reviewsCompleted }),
    reviews,
    decisions,
    activities,
    hasFullText: Boolean(fileRow?.text_key || fullTextRow),
    file: fileRow
      ? {
          name: fileRow.file_name,
          size: fileRow.size,
          version: fileRow.version,
          parseStatus: fileRow.parse_status,
          parseError: fileRow.parse_error,
        }
      : null,
    permissions: {
      viewerRole: role,
      canSeeReviewerNames: isEditor,
      canDecide: isEditor,
      canInviteReviewers: isEditor,
      canPrecheck: isEditor || Boolean(myReview && myReview.status !== 'declined'),
      canParse: isEditor || isAuthor,
      myReviewId: myReview?.id ?? null,
      myReviewStatus: myReview?.status ?? null,
    },
  });
});

function formString(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

manuscripts.post('/manuscripts', async (c) => {
  const user = requireUser(c);

  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    return c.json({ error: 'invalid_body' }, 400);
  }

  const tenantId = formString(form, 'tenantId');
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  const role = requireTenantAccess(c, tenantId);
  if (role !== 'author') return c.json({ error: 'forbidden' }, 403);

  const journalId = formString(form, 'journalId');
  const title = formString(form, 'title');
  const abstract = formString(form, 'abstract');
  const articleType = (formString(form, 'articleType') || 'research') as ArticleType;
  const pdfEntry = form.get('file');
  if (!pdfEntry || typeof pdfEntry === 'string') {
    return c.json({ error: 'pdf_required' }, 400);
  }
  const pdf = pdfEntry as File;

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
  if (pdf.size === 0) {
    return c.json({ error: 'pdf_required' }, 400);
  }
  if (!pdf.name.toLowerCase().endsWith('.pdf') && pdf.type !== 'application/pdf') {
    return c.json({ error: 'pdf_required' }, 400);
  }

  const journal = await c.env.DB.prepare(
    'SELECT id, code_prefix FROM journals WHERE id = ? AND tenant_id = ?',
  )
    .bind(journalId, tenantId)
    .first<{ id: string; code_prefix: string }>();
  if (!journal) return c.json({ error: 'invalid_journal' }, 400);

  const keywords = formString(form, 'keywords')
    .split(/[;,，；]/)
    .map((keyword) => keyword.trim())
    .filter(Boolean)
    .slice(0, 8)
    .join('; ');
  const coverLetter = formString(form, 'coverLetter') || null;
  if (coverLetter && coverLetter.length > 5000) {
    return c.json({ error: 'cover_letter_too_long' }, 400);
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
  const fileId = crypto.randomUUID();

  const pdfKey = `manuscripts/${tenantId}/${id}/v1/original.pdf`;

  try {
    await c.env.MANUSCRIPTS.put(pdfKey, pdf.stream(), {
      httpMetadata: { contentType: pdf.type || 'application/pdf' },
      customMetadata: { tenantId, manuscriptId: id, kind: 'manuscript' },
    });
  } catch (error) {
    console.error('r2 upload failed', error);
    return c.json({ error: 'file_storage_failed' }, 500);
  }

  const statements = [
    c.env.DB.prepare(
      `INSERT INTO manuscripts
         (id, tenant_id, journal_id, author_id, code, title, abstract, keywords, article_type,
          status, cover_letter, submitted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?, ?)`,
    ).bind(id, tenantId, journalId, user.id, code, title, abstract, keywords, articleType, coverLetter, now, now, now),
    c.env.DB.prepare(
      `INSERT INTO manuscript_files
         (id, tenant_id, manuscript_id, kind, file_name, content_type, size, storage_key,
          version, uploaded_by, created_at)
       VALUES (?, ?, ?, 'manuscript', ?, ?, ?, ?, 1, ?, ?)`,
    ).bind(fileId, tenantId, id, pdf.name, pdf.type || 'application/pdf', pdf.size, pdfKey, user.id, now),
  ];

  try {
    await c.env.DB.batch(statements);
  } catch (error) {
    await c.env.MANUSCRIPTS.delete(pdfKey);
    throw error;
  }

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

manuscripts.post('/manuscripts/:id/parse', async (c) => {
  const user = requireUser(c);
  const manuscriptId = c.req.param('id');
  const manuscript = await c.env.DB.prepare(
    'SELECT id, tenant_id, author_id FROM manuscripts WHERE id = ?',
  )
    .bind(manuscriptId)
    .first<{ id: string; tenant_id: string; author_id: string }>();
  if (!manuscript) return c.json({ error: 'not_found' }, 404);

  const role = roleInTenant(user, manuscript.tenant_id);
  if (!role) return c.json({ error: 'forbidden' }, 403);
  if (!isEditorRole(role) && manuscript.author_id !== user.id) {
    return c.json({ error: 'forbidden' }, 403);
  }

  const file = await c.env.DB.prepare(
    `SELECT id, storage_key, version, parse_status, parse_started_at, text_key
     FROM manuscript_files
     WHERE manuscript_id = ? AND tenant_id = ?
     ORDER BY version DESC, created_at DESC
     LIMIT 1`,
  )
    .bind(manuscriptId, manuscript.tenant_id)
    .first<{
      id: string;
      storage_key: string;
      version: number;
      parse_status: string;
      parse_started_at: string | null;
      text_key: string | null;
    }>();
  if (!file) return c.json({ error: 'file_not_found' }, 404);

  if (file.parse_status === 'ready' && file.text_key) {
    return c.json({ status: 'ready', already: true });
  }
  if (file.parse_status === 'parsing') {
    const startedAt = file.parse_started_at ? Date.parse(file.parse_started_at) : 0;
    // A Worker killed by CPU/memory limits leaves the row in "parsing" forever.
    // Treat an old attempt as stale so the author or editor can retry.
    const stale = !startedAt || Date.now() - startedAt > 2 * 60 * 1000;
    if (!stale) return c.json({ error: 'parse_in_progress' }, 409);
  }

  await c.env.DB.prepare(
    "UPDATE manuscript_files SET parse_status = 'parsing', parse_error = NULL, parse_started_at = ? WHERE id = ?",
  )
    .bind(new Date().toISOString(), file.id)
    .run();

  try {
    const object = await c.env.MANUSCRIPTS.get(file.storage_key);
    if (!object) throw new Error('r2_object_missing');

    const extraction = await extractPdfText(await object.arrayBuffer());
    if (!extraction.text) throw new Error('no_text_layer');

    const textKey = `manuscripts/${manuscript.tenant_id}/${manuscriptId}/v${file.version}/extracted.txt`;
    await c.env.MANUSCRIPTS.put(textKey, extraction.text, {
      httpMetadata: { contentType: 'text/plain; charset=utf-8' },
      customMetadata: {
        tenantId: manuscript.tenant_id,
        manuscriptId,
        kind: 'extracted-text',
      },
    });

    await c.env.DB.prepare(
      `UPDATE manuscript_files
       SET parse_status = 'ready', parse_error = NULL, text_key = ?, parsed_at = ?, parser = 'unpdf'
       WHERE id = ?`,
    )
      .bind(textKey, new Date().toISOString(), file.id)
      .run();

    return c.json({
      status: 'ready',
      totalPages: extraction.totalPages,
      chars: extraction.text.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'parse_failed';
    await c.env.DB.prepare(
      "UPDATE manuscript_files SET parse_status = 'failed', parse_error = ? WHERE id = ?",
    )
      .bind(message.slice(0, 500), file.id)
      .run();
    return c.json({ error: 'parse_failed', detail: message.slice(0, 500) }, 422);
  }
});

manuscripts.post('/manuscripts/:id/references/verify', async (c) => {
  const user = requireUser(c);
  const manuscriptId = c.req.param('id');

  const manuscript = await c.env.DB.prepare(
    'SELECT id, tenant_id, author_id FROM manuscripts WHERE id = ?',
  )
    .bind(manuscriptId)
    .first<{ id: string; tenant_id: string; author_id: string }>();
  if (!manuscript) return c.json({ error: 'not_found' }, 404);

  const role = roleInTenant(user, manuscript.tenant_id);
  if (!role) return c.json({ error: 'forbidden' }, 403);

  const isAuthor = manuscript.author_id === user.id;
  const isReviewer = Boolean(
    await c.env.DB.prepare(
      "SELECT 1 AS ok FROM reviews WHERE manuscript_id = ? AND reviewer_id = ? AND status IN ('invited', 'accepted', 'completed') LIMIT 1",
    )
      .bind(manuscriptId, user.id)
      .first<{ ok: number }>(),
  );
  if (!isEditorRole(role) && !isAuthor && !isReviewer) {
    return c.json({ error: 'forbidden' }, 403);
  }

  const text = await loadManuscriptText(c.env, manuscriptId, manuscript.tenant_id);
  if (!text) return c.json({ error: 'full_text_missing' }, 409);

  const body = (await c.req.json().catch(() => ({}))) as { limit?: number };
  const report = await verifyReferences(c.env, text, { limit: body.limit });
  return c.json({ report });
});

manuscripts.get('/manuscripts/:id/file', async (c) => {
  const user = requireUser(c);
  const manuscriptId = c.req.param('id');
  const manuscript = await c.env.DB.prepare(
    'SELECT id, tenant_id, author_id FROM manuscripts WHERE id = ?',
  )
    .bind(manuscriptId)
    .first<{ id: string; tenant_id: string; author_id: string }>();
  if (!manuscript) return c.json({ error: 'not_found' }, 404);

  const role = roleInTenant(user, manuscript.tenant_id);
  if (!role) return c.json({ error: 'forbidden' }, 403);

  const isAuthor = manuscript.author_id === user.id;
  const isReviewer = Boolean(
    await c.env.DB.prepare(
      "SELECT 1 AS ok FROM reviews WHERE manuscript_id = ? AND reviewer_id = ? AND status IN ('invited', 'accepted', 'completed') LIMIT 1",
    )
      .bind(manuscriptId, user.id)
      .first<{ ok: number }>(),
  );
  if (!isEditorRole(role) && !isAuthor && !isReviewer) {
    return c.json({ error: 'forbidden' }, 403);
  }

  const file = await c.env.DB.prepare(
    `SELECT file_name, content_type, size, storage_key
     FROM manuscript_files
     WHERE manuscript_id = ? AND tenant_id = ?
     ORDER BY version DESC, created_at DESC
     LIMIT 1`,
  )
    .bind(manuscriptId, manuscript.tenant_id)
    .first<{ file_name: string; content_type: string; size: number; storage_key: string }>();
  if (!file) return c.json({ error: 'file_not_found' }, 404);

  const object = await c.env.MANUSCRIPTS.get(file.storage_key);
  if (!object) return c.json({ error: 'file_not_found' }, 404);

  const headers = new Headers();
  headers.set('content-type', file.content_type || 'application/pdf');
  headers.set('content-length', String(file.size));
  headers.set('content-disposition', `inline; filename*=UTF-8''${encodeURIComponent(file.file_name)}`);
  headers.set('cache-control', 'private, max-age=0, must-revalidate');
  return new Response(object.body, { headers });
});

export default manuscripts;
