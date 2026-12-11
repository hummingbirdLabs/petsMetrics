import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { roleInTenant } from '../lib/session';
import { requireUser } from '../middleware/session';
import { createModelRouter } from '../lib/harness/model-router';
import { recordAgentTask } from '../lib/harness/audit';
import { generateReviewDraft, toReviewTaskResponse } from '../lib/review-task';
import type { ReviewTaskManuscript } from '../lib/review-task';

const reviewTask = new Hono<AppEnv>();

interface TaskBody {
  instructions?: string;
}

interface ReviewRow {
  id: string;
  status: string;
}

/**
 * Reviewer-only task endpoint. The assigned reviewer must have accepted the
 * invitation. The harness reads only this manuscript, journal policy and
 * knowledge-base documents; other reviewers' comments and confidential editor
 * notes are never loaded. The result is a draft that the reviewer applies
 * manually to the existing review form.
 */
reviewTask.post('/manuscripts/:id/review-task', async (c) => {
  const started = Date.now();
  const user = requireUser(c);
  const manuscriptId = c.req.param('id');
  const body = (await c.req.json().catch(() => null)) as TaskBody | null;
  const instructions =
    typeof body?.instructions === 'string' ? body.instructions.trim().slice(0, 500) : '';

  const manuscript = await c.env.DB.prepare(
    `SELECT m.id, m.tenant_id, m.journal_id, m.code, m.title, m.abstract, m.keywords,
            m.status, m.article_type, j.name AS journal_name
     FROM manuscripts m
     JOIN journals j ON j.id = m.journal_id
     WHERE m.id = ?`,
  )
    .bind(manuscriptId)
    .first<ReviewTaskManuscript>();

  if (!manuscript) return c.json({ error: 'not_found' }, 404);

  const role = roleInTenant(user, manuscript.tenant_id);
  if (!role) return c.json({ error: 'forbidden' }, 403);

  const review = await c.env.DB.prepare(
    `SELECT id, status
     FROM reviews
     WHERE manuscript_id = ? AND reviewer_id = ?
     ORDER BY invited_at DESC
     LIMIT 1`,
  )
    .bind(manuscript.id, user.id)
    .first<ReviewRow>();

  if (!review) return c.json({ error: 'forbidden' }, 403);
  if (review.status === 'invited') return c.json({ error: 'review_not_accepted' }, 409);
  if (review.status === 'declined') return c.json({ error: 'review_declined' }, 409);
  if (review.status === 'completed') {
    return c.json({ error: 'review_already_submitted' }, 409);
  }

  const result = await generateReviewDraft(
    c.env,
    createModelRouter(c.env),
    manuscript,
    user.id,
    user.locale === 'zh' ? 'zh' : 'en',
    instructions,
  );

  if (!result) return c.json({ error: 'full_text_missing' }, 409);

  let taskId: string | undefined;
  try {
    taskId = await recordAgentTask(c.env.DB, {
      tenantId: manuscript.tenant_id,
      manuscriptId: manuscript.id,
      actorId: user.id,
      actorRole: role,
      taskType: 'review_draft',
      status: 'draft',
      provider: result.provider,
      model: result.model,
      input: {
        instructions,
        locale: user.locale === 'zh' ? 'zh' : 'en',
      },
      deliverable: result.deliverable,
      citations: result.deliverable.citations,
      tools: result.toolTrace,
      usage: result.usage,
      latencyMs: Date.now() - started,
    });
  } catch (error) {
    console.error('review task: audit write failed', error);
  }

  return c.json(toReviewTaskResponse(result, taskId));
});

export default reviewTask;
