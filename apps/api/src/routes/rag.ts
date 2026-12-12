import { Hono } from 'hono';
import type { RagAskResponse, RagIngestResponse, RagUploadResponse } from '@vertex/shared';
import type { AppEnv } from '../types';
import { isEditorRole } from '../lib/session';
import { createModelRouter } from '../lib/harness/model-router';
import { extractPdfText } from '../lib/pdf';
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

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

function deriveTitle(source: string): string {
  const firstLine = source
    .split(/\r?\n/)
    .map((line) => line.replace(/^#+\s*/, '').trim())
    .find((line) => line.length > 0);
  const title = (firstLine ?? '').replace(/\s+/g, ' ').slice(0, 120).trim();
  return title.length >= 3 ? title : 'Untitled document';
}

function sanitizeTitle(raw: string): string {
  const title = raw.replace(/\s+/g, ' ').trim().slice(0, 300);
  return title.length >= 3 ? title : 'Untitled document';
}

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

  const text = body?.text ?? '';
  if (text.length > 200_000) return c.json({ error: 'text_too_long' }, 400);

  const title = body?.title?.trim() ? sanitizeTitle(body.title.trim()) : deriveTitle(text);
  if (!body?.title?.trim() && !text.trim()) return c.json({ error: 'missing_content' }, 400);

  const journalId = body?.journalId?.trim() || null;
  if (!(await journalInTenant(c.env.DB, tenantId, journalId))) {
    return c.json({ error: 'invalid_journal' }, 400);
  }

  const sourceType = (body?.sourceType ?? 'text') as SourceType;
  if (!SOURCE_TYPES.includes(sourceType)) return c.json({ error: 'invalid_source_type' }, 400);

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

interface UploadedFile {
  name: string;
  size: number;
  type: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

function isUploadedFile(value: unknown): value is UploadedFile {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as UploadedFile).name === 'string' &&
    typeof (value as UploadedFile).size === 'number' &&
    typeof (value as UploadedFile).arrayBuffer === 'function'
  );
}

rag.post('/rag/documents/upload', async (c) => {
  const user = requireUser(c);
  let form: FormData | null = null;
  let formError: unknown = null;
  try {
    form = await c.req.formData();
  } catch (error) {
    formError = error;
  }
  if (!form) {
    console.error('rag upload form parse failed', formError);
    return c.json(
      {
        error: 'invalid_form',
        detail: formError instanceof Error ? formError.message : String(formError ?? 'empty form'),
      },
      400,
    );
  }

  const tenantId = String(form.get('tenantId') ?? '').trim();
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  const role = requireTenantAccess(c, tenantId);
  if (!isEditorRole(role)) return c.json({ error: 'forbidden' }, 403);

  const journalId = String(form.get('journalId') ?? '').trim() || null;
  if (!(await journalInTenant(c.env.DB, tenantId, journalId))) {
    return c.json({ error: 'invalid_journal' }, 400);
  }

  const file = form.get('file');
  if (!isUploadedFile(file)) return c.json({ error: 'missing_file' }, 400);
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
    return c.json({ error: 'unsupported_file' }, 400);
  }
  if (file.size === 0) return c.json({ error: 'empty_file' }, 400);
  if (file.size > MAX_UPLOAD_BYTES) return c.json({ error: 'file_too_large' }, 400);

  console.log('rag upload start', file.name, file.size, 'tenant', tenantId);

  let text = '';
  try {
    const extraction = await extractPdfText(await file.arrayBuffer());
    text = extraction.text.trim();
  } catch (error) {
    console.error('rag pdf parse failed', file.name, error);
    return c.json(
      { error: 'parse_failed', detail: error instanceof Error ? error.message : String(error) },
      422,
    );
  }
  if (!text) return c.json({ error: 'no_text_layer' }, 422);

  const providedTitle = String(form.get('title') ?? '').trim();
  const title = providedTitle
    ? sanitizeTitle(providedTitle)
    : sanitizeTitle(file.name.replace(/\.pdf$/i, ''));

  const id = await createRagDocument(c.env.DB, {
    tenantId,
    journalId,
    title,
    sourceType: 'pdf',
    sourceUri: file.name.slice(0, 500),
    version: null,
    createdBy: user.id,
  });

  try {
    const result = await appendRagText(
      c.env.DB,
      createModelRouter(c.env),
      tenantId,
      id,
      text,
    );
    if (result.inserted === 0) throw new Error('no_chunks');
    await finalizeRagDocument(c.env.DB, tenantId, id);

    const response: RagUploadResponse = {
      id,
      title,
      fileName: file.name,
      status: 'ready',
      chunks: result.inserted,
      embedded: result.embedded,
    };
    return c.json(response, 201);
  } catch (error) {
    await deleteRagDocument(c.env.DB, tenantId, id).catch(() => undefined);
    console.error('rag pdf ingest failed', file.name, error);
    return c.json(
      { error: 'ingest_failed', detail: error instanceof Error ? error.message : String(error) },
      500,
    );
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
  try {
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
  } catch (error) {
    console.error('rag ask failed', error);
    return c.json(
      {
        error: 'ask_failed',
        detail: error instanceof Error ? error.message : String(error),
      },
      500,
    );
  }
});

export default rag;
