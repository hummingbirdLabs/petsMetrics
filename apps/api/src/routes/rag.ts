import { Hono } from 'hono';
import type { RagAskResponse, RagIngestResponse } from '@vertex/shared';
import type { AppEnv } from '../types';
import { isEditorRole } from '../lib/session';
import { createModelRouter } from '../lib/harness/model-router';
import { requireTenantAccess, requireUser } from '../middleware/session';
import {
  appendRagText,
  createRagDocument,
  deleteRagDocument,
  finalizeRagDocument,
  listRagDocuments,
  searchRag,
} from '../lib/rag/store';

const rag = new Hono<AppEnv>();

const SOURCE_TYPES = ['text', 'markdown', 'pdf', 'url'] as const;
type SourceType = (typeof SOURCE_TYPES)[number];

async function journalInTenant(
  db: D1Database,
  tenantId: string,
  journalId: string | null,
): Promise<boolean> {
  if (!journalId) return true;
  const row = await db
    .prepare('SELECT id FROM journals WHERE id = ? AND tenant_id = ?')
    .bind(journalId, tenantId)
    .first<{ id: string }>();
  return Boolean(row);
}

rag.post('/rag/documents', async (c) => {
  const user = requireUser(c);
  const body = (await c.req.json().catch(() => null)) as
    | {
        tenantId?: string;
        journalId?: string | null;
        title?: string;
        text?: string;
        sourceType?: string;
        sourceUri?: string | null;
        version?: string | null;
      }
    | null;

  const tenantId = body?.tenantId?.trim();
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  const role = requireTenantAccess(c, tenantId);
  if (!isEditorRole(role)) return c.json({ error: 'forbidden' }, 403);

  const title = body?.title?.trim() ?? '';
  if (title.length < 3 || title.length > 300) return c.json({ error: 'invalid_title' }, 400);

  const journalId = body?.journalId?.trim() || null;
  if (!(await journalInTenant(c.env.DB, tenantId, journalId))) {
    return c.json({ error: 'invalid_journal' }, 400);
  }

  const sourceType = (body?.sourceType ?? 'text') as SourceType;
  if (!SOURCE_TYPES.includes(sourceType)) return c.json({ error: 'invalid_source_type' }, 400);

  const text = body?.text ?? '';
  if (text.length > 200_000) return c.json({ error: 'text_too_long' }, 400);

  const sourceUri = body?.sourceUri?.trim() || null;
  if (sourceUri && sourceUri.length > 500) return c.json({ error: 'source_uri_too_long' }, 400);

  const version = body?.version?.trim() || null;
  if (version && version.length > 40) return c.json({ error: 'version_too_long' }, 400);

  const router = createModelRouter(c.env);
  const id = await createRagDocument(c.env.DB, {
    tenantId,
    journalId,
    title,
    sourceType,
    sourceUri,
    version,
    createdBy: user.id,
  });

  try {
    let chunks = 0;
    let embedded = false;

    if (text.trim()) {
      const result = await appendRagText(c.env.DB, router, tenantId, id, text);
      chunks = result.inserted;
      embedded = result.embedded;
      await finalizeRagDocument(c.env.DB, tenantId, id);
    }

    const response: RagIngestResponse = {
      id,
      status: text.trim() ? 'ready' : 'processing',
      chunks,
      embedded,
    };
    return c.json(response, 201);
  } catch (error) {
    await deleteRagDocument(c.env.DB, tenantId, id).catch(() => undefined);
    console.error('rag document ingest failed', error);
    return c.json({ error: 'ingest_failed' }, 500);
  }
});

rag.post('/rag/documents/:id/chunks', async (c) => {
  const user = requireUser(c);
  const documentId = c.req.param('id');
  const body = (await c.req.json().catch(() => null)) as
    | { tenantId?: string; text?: string }
    | null;

  const tenantId = body?.tenantId?.trim();
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  const role = requireTenantAccess(c, tenantId);
  if (!isEditorRole(role)) return c.json({ error: 'forbidden' }, 403);

  const text = body?.text ?? '';
  if (!text.trim()) return c.json({ error: 'missing_text' }, 400);
  if (text.length > 200_000) return c.json({ error: 'text_too_long' }, 400);

  try {
    const result = await appendRagText(
      c.env.DB,
      createModelRouter(c.env),
      tenantId,
      documentId,
      text,
    );
    return c.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ingest_failed';
    if (message === 'document_not_found') return c.json({ error: 'not_found' }, 404);
    if (message === 'document_already_finalized') return c.json({ error: 'already_finalized' }, 409);
    console.error('rag chunk ingest failed', error);
    return c.json({ error: 'ingest_failed' }, 500);
  }
});

rag.post('/rag/documents/:id/finalize', async (c) => {
  requireUser(c);
  const documentId = c.req.param('id');
  const body = (await c.req.json().catch(() => null)) as { tenantId?: string } | null;
  const tenantId = body?.tenantId?.trim();
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  const role = requireTenantAccess(c, tenantId);
  if (!isEditorRole(role)) return c.json({ error: 'forbidden' }, 403);

  const updated = await finalizeRagDocument(c.env.DB, tenantId, documentId);
  if (!updated) return c.json({ error: 'not_found' }, 404);
  return c.json({ ok: true });
});

rag.get('/rag/documents', async (c) => {
  requireUser(c);
  const tenantId = c.req.query('tenantId');
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  const role = requireTenantAccess(c, tenantId);
  if (!isEditorRole(role)) return c.json({ error: 'forbidden' }, 403);

  const journalId = c.req.query('journalId') || null;
  if (!(await journalInTenant(c.env.DB, tenantId, journalId))) {
    return c.json({ error: 'invalid_journal' }, 400);
  }

  const documents = await listRagDocuments(c.env.DB, tenantId, journalId);
  return c.json({ documents });
});

rag.delete('/rag/documents/:id', async (c) => {
  requireUser(c);
  const documentId = c.req.param('id');
  const tenantId = c.req.query('tenantId');
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  const role = requireTenantAccess(c, tenantId);
  if (!isEditorRole(role)) return c.json({ error: 'forbidden' }, 403);

  const deleted = await deleteRagDocument(c.env.DB, tenantId, documentId);
  if (!deleted) return c.json({ error: 'not_found' }, 404);
  return c.json({ ok: true });
});

rag.post('/rag/search', async (c) => {
  requireUser(c);
  const body = (await c.req.json().catch(() => null)) as
    | { tenantId?: string; journalId?: string | null; query?: string; topK?: number }
    | null;

  const tenantId = body?.tenantId?.trim();
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);
  requireTenantAccess(c, tenantId);

  const query = body?.query?.trim() ?? '';
  if (query.length < 3 || query.length > 500) return c.json({ error: 'invalid_query' }, 400);

  const journalId = body?.journalId?.trim() || null;
  if (!(await journalInTenant(c.env.DB, tenantId, journalId))) {
    return c.json({ error: 'invalid_journal' }, 400);
  }

  const response = await searchRag(c.env.DB, createModelRouter(c.env), {
    tenantId,
    journalId,
    query,
    topK: body?.topK,
    scanLimit: c.env.RAG_SCAN_LIMIT ? Number(c.env.RAG_SCAN_LIMIT) : undefined,
  });
  return c.json(response);
});

rag.post('/rag/ask', async (c) => {
  requireUser(c);
  const body = (await c.req.json().catch(() => null)) as
    | { tenantId?: string; journalId?: string | null; question?: string; topK?: number }
    | null;

  const tenantId = body?.tenantId?.trim();
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);
  requireTenantAccess(c, tenantId);

  const question = body?.question?.trim() ?? '';
  if (question.length < 3 || question.length > 500) {
    return c.json({ error: 'invalid_question' }, 400);
  }

  const journalId = body?.journalId?.trim() || null;
  if (!(await journalInTenant(c.env.DB, tenantId, journalId))) {
    return c.json({ error: 'invalid_journal' }, 400);
  }

  const router = createModelRouter(c.env);
  const search = await searchRag(c.env.DB, router, {
    tenantId,
    journalId,
    query: question,
    topK: body?.topK,
    scanLimit: c.env.RAG_SCAN_LIMIT ? Number(c.env.RAG_SCAN_LIMIT) : undefined,
  });

  let mode: 'generated' | 'extractive' = 'extractive';
  let answer: string | null = null;

  if (router.available && search.results.length > 0) {
    const excerpts = search.results
      .map(
        (result, index) =>
          `[${index + 1}] ${result.title} — ${result.section ?? 'Document'}${
            result.pageStart ? ` (p.${result.pageStart})` : ''
          }\n${result.content}`,
      )
      .join('\n\n');

    const generated = await router.chat(
      [
        {
          role: 'system',
          content:
            'You are a knowledge-base assistant. Answer the user question using ONLY the numbered excerpts. Cite excerpts as [1], [2] where relevant. If the excerpts do not contain the answer, say that the source does not specify it. Answer in the same language as the question. Be concise and do not invent details.',
        },
        {
          role: 'user',
          content: `Question: ${question}\n\nExcerpts:\n${excerpts}`,
        },
      ],
      { maxTokens: 700, temperature: 0.2 },
    );

    if (generated) {
      answer = generated.text;
      mode = 'generated';
    }
  }

  const response: RagAskResponse = {
    mode,
    retrieval: search.retrieval,
    answer,
    citations: search.results,
  };
  return c.json(response);
});

export default rag;
