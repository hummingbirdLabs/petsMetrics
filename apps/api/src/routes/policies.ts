import { Hono } from 'hono';
import type { PolicyAnswerResponse } from '@vertex/shared';
import type { AppEnv } from '../types';
import { requireTenantAccess, requireUser } from '../middleware/session';
import { createModelRouter } from '../lib/harness/model-router';
import { searchPolicyCitations } from '../lib/rag/policy-search';

const policies = new Hono<AppEnv>();

interface AskBody {
  tenantId?: string;
  journalId?: string;
  question?: string;
}

policies.post('/policies/ask', async (c) => {
  requireUser(c);
  const body = (await c.req.json().catch(() => null)) as AskBody | null;

  const tenantId = body?.tenantId?.trim();
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  requireTenantAccess(c, tenantId);

  const question = body?.question?.trim() ?? '';
  if (question.length < 3 || question.length > 500) {
    return c.json({ error: 'invalid_question' }, 400);
  }

  const journalId = body?.journalId?.trim() || null;
  const router = createModelRouter(c.env);

  const search = await searchPolicyCitations(c.env.DB, router, {
    tenantId,
    journalId,
    question,
  });

  if (journalId && !search.journalNames.has(journalId)) {
    return c.json({ error: 'invalid_journal' }, 400);
  }

  if (search.chunkCount === 0 || search.citations.length === 0) {
    const empty: PolicyAnswerResponse = {
      mode: 'extractive',
      retrieval: search.retrieval,
      answer: null,
      citations: [],
    };
    return c.json(empty);
  }

  let mode: 'generated' | 'extractive' = 'extractive';
  let answer: string | null = null;

  if (router.available) {
    const excerpts = search.citations
      .map(
        (citation, index) =>
          `[${index + 1}] ${citation.title} — ${citation.section}\n${citation.content}`,
      )
      .join('\n\n');

    const result = await router.chat(
      [
        {
          role: 'system',
          content:
            'You are the editorial policy assistant for an academic publisher. Answer the user question using ONLY the numbered policy excerpts. Cite excerpts as [1], [2] where relevant. If the excerpts do not contain the answer, say that the policy does not specify it and suggest contacting the editorial office. Answer in the same language as the user question. Be concise and do not invent policy details.',
        },
        {
          role: 'user',
          content: `Question: ${question}\n\nPolicy excerpts:\n${excerpts}`,
        },
      ],
      { maxTokens: 700, temperature: 0.2 },
    );

    if (result) {
      answer = result.text;
      mode = 'generated';
    }
  }

  const response: PolicyAnswerResponse = {
    mode,
    retrieval: search.retrieval,
    answer,
    citations: search.citations,
  };
  return c.json(response);
});

export default policies;
