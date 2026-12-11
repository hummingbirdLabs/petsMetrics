import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { roleInTenant } from '../lib/session';
import { requireUser } from '../middleware/session';
import { createModelRouter } from '../lib/harness/model-router';
import { answerAuthorQuestion } from '../lib/author-ask';
import type { AuthorAskManuscript, AuthorAskTurn } from '../lib/author-ask';

const authorAsk = new Hono<AppEnv>();

const MAX_HISTORY_TURNS = 4;
const MAX_HISTORY_ANSWER = 1_200;

interface AskBody {
  question?: string;
  history?: unknown;
}

function normalizeHistory(value: unknown): AuthorAskTurn[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      question:
        typeof item.question === 'string' ? item.question.trim().slice(0, 500) : '',
      answer:
        typeof item.answer === 'string'
          ? item.answer.trim().slice(0, MAX_HISTORY_ANSWER)
          : '',
    }))
    .filter((turn) => turn.question.length >= 3)
    .slice(-MAX_HISTORY_TURNS);
}

interface AskBody {
  question?: string;
}

/**
 * Author-facing Q&A over the author's own manuscript, the journal policy,
 * anonymised completed reviews and the latest decision letter. Editors and
 * reviewers use the pre-check / editorial agent instead, so this route is
 * deliberately restricted to the manuscript owner.
 */
authorAsk.post('/manuscripts/:id/ask', async (c) => {
  const user = requireUser(c);
  const manuscriptId = c.req.param('id');
  const body = (await c.req.json().catch(() => null)) as AskBody | null;
  const question = typeof body?.question === 'string' ? body.question.trim() : '';

  if (question.length < 3 || question.length > 500) {
    return c.json({ error: 'invalid_question' }, 400);
  }

  const manuscript = await c.env.DB.prepare(
    `SELECT m.id, m.tenant_id, m.journal_id, m.author_id, m.title, m.abstract, m.keywords,
            m.status, m.article_type, m.submitted_at, j.name AS journal_name
     FROM manuscripts m
     JOIN journals j ON j.id = m.journal_id
     WHERE m.id = ?`,
  )
    .bind(manuscriptId)
    .first<AuthorAskManuscript>();

  if (!manuscript) return c.json({ error: 'not_found' }, 404);
  if (manuscript.author_id !== user.id) return c.json({ error: 'forbidden' }, 403);
  if (!roleInTenant(user, manuscript.tenant_id)) return c.json({ error: 'forbidden' }, 403);

  const result = await answerAuthorQuestion(
    c.env,
    createModelRouter(c.env),
    manuscript,
    question,
    normalizeHistory(body?.history),
  );

  if (!result) return c.json({ error: 'full_text_missing' }, 409);
  return c.json(result);
});

export default authorAsk;
