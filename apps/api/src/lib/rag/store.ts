import type { RagDocumentSummary, RagSearchResponse } from '@vertex/shared';
import type { ModelRouter } from '../harness/model-router';
import { cosine } from '../recommendation';
import { chunkText } from './chunk';

export interface CreateRagDocumentInput {
  tenantId: string;
  journalId: string | null;
  title: string;
  sourceType: 'text' | 'markdown' | 'pdf' | 'url';
  sourceUri: string | null;
  version: string | null;
  createdBy: string;
}

export interface RagSearchInput {
  tenantId: string;
  journalId: string | null;
  query: string;
  topK?: number;
  scanLimit?: number;
}

export interface RagSearchResult {
  chunkId: string;
  documentId: string;
  title: string;
  journalId: string | null;
  section: string | null;
  pageStart: number | null;
  pageEnd: number | null;
  content: string;
  score: number;
  lexicalScore: number;
  semanticScore: number;
}

interface RagDocumentRow {
  id: string;
  tenant_id: string;
  journal_id: string | null;
  title: string;
  source_type: 'text' | 'markdown' | 'pdf' | 'url';
  source_uri: string | null;
  version: string | null;
  status: 'processing' | 'ready' | 'failed';
  chunk_count: number;
  created_at: string;
  updated_at: string;
}

interface RagChunkRow {
  chunk_id: string;
  document_id: string;
  section: string | null;
  page_start: number | null;
  page_end: number | null;
  content: string;
  embedding: string | null;
  title: string;
  journal_id: string | null;
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 'our', 'we',
  'using', 'based', 'study', 'paper', 'results', 'show', 'shows', 'approach', 'method',
  'methods', 'data', 'into', 'than', 'then', 'their', 'these', 'those', 'have', 'has',
  'been', 'can', 'not', 'but', 'its', 'also', 'such', 'which', 'when', 'where', 'who',
  'will', 'more', 'most', 'other', 'over', 'under', 'between', 'within', 'through', 'via',
  'use', 'used', 'new', 'two', 'one', 'all', 'any', 'may', 'might', 'should', 'could',
]);

/**
 * Bilingual tokenizer: ASCII words plus CJK bigrams. The policy fallback uses
 * the older English-only tokenizer; user documents may be Chinese, so RAG
 * retrieval needs its own tokenizer.
 */
export function tokenizeRag(text: string): string[] {
  const lower = text.toLowerCase();
  const ascii = lower.match(/[a-z0-9]{2,}/g) ?? [];
  const cjkRuns = lower.match(/[\u4e00-\u9fff]+/g) ?? [];
  const grams: string[] = [];

  for (const run of cjkRuns) {
    if (run.length === 1) {
      grams.push(run);
    } else {
      for (let index = 0; index < run.length - 1; index += 1) {
        grams.push(run.slice(index, index + 2));
      }
    }
  }

  return [...new Set([...ascii.filter((token) => !STOPWORDS.has(token)), ...grams])];
}

export async function createRagDocument(
  db: D1Database,
  input: CreateRagDocumentInput,
): Promise<string> {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO rag_documents
         (id, tenant_id, journal_id, title, source_type, source_uri, version, status, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'processing', ?, ?, ?)`,
    )
    .bind(
      id,
      input.tenantId,
      input.journalId,
      input.title,
      input.sourceType,
      input.sourceUri,
      input.version,
      input.createdBy,
      now,
      now,
    )
    .run();

  return id;
}

export async function appendRagText(
  db: D1Database,
  router: ModelRouter,
  tenantId: string,
  documentId: string,
  text: string,
): Promise<{ inserted: number; embedded: boolean; model: string | null }> {
  const document = await db
    .prepare('SELECT id, status FROM rag_documents WHERE id = ? AND tenant_id = ?')
    .bind(documentId, tenantId)
    .first<{ id: string; status: string }>();

  if (!document) throw new Error('document_not_found');
  if (document.status === 'ready') throw new Error('document_already_finalized');

  const chunks = chunkText(text);
  if (chunks.length === 0) return { inserted: 0, embedded: false, model: null };

  const maxRow = await db
    .prepare('SELECT COALESCE(MAX(chunk_index), -1) AS max_index FROM rag_chunks WHERE document_id = ?')
    .bind(documentId)
    .first<{ max_index: number }>();
  const start = (maxRow?.max_index ?? -1) + 1;

  const vectors: Array<number[] | null> = chunks.map(() => null);
  let embeddingModel: string | null = null;

  if (router.canEmbed) {
    const batchSize = 16;
    for (let index = 0; index < chunks.length; index += batchSize) {
      const batch = chunks.slice(index, index + batchSize);
      const result = await router.embed(batch.map((chunk) => chunk.content));
      if (!result) continue;
      if (!embeddingModel) embeddingModel = result.model;
      result.vectors.forEach((vector, offset) => {
        vectors[index + offset] = vector;
      });
    }
  }

  const now = new Date().toISOString();
  const statements = chunks.map((chunk, index) =>
    db
      .prepare(
        `INSERT OR REPLACE INTO rag_chunks
           (id, tenant_id, document_id, chunk_index, section, page_start, page_end, content, embedding, embedding_model, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        tenantId,
        documentId,
        start + index,
        chunk.section,
        chunk.pageStart,
        chunk.pageEnd,
        chunk.content,
        vectors[index] ? JSON.stringify(vectors[index]) : null,
        vectors[index] ? embeddingModel : null,
        now,
      ),
  );

  for (let index = 0; index < statements.length; index += 50) {
    await db.batch(statements.slice(index, index + 50));
  }

  return {
    inserted: chunks.length,
    embedded: vectors.some((vector) => vector !== null),
    model: embeddingModel,
  };
}

export async function finalizeRagDocument(
  db: D1Database,
  tenantId: string,
  documentId: string,
): Promise<boolean> {
  const result = await db
    .prepare("UPDATE rag_documents SET status = 'ready', updated_at = ? WHERE id = ? AND tenant_id = ?")
    .bind(new Date().toISOString(), documentId, tenantId)
    .run();
  return (result.meta.changes ?? 0) > 0;
}

export async function listRagDocuments(
  db: D1Database,
  tenantId: string,
  journalId: string | null,
): Promise<RagDocumentSummary[]> {
  const rows = await db
    .prepare(
      `SELECT d.id, d.tenant_id, d.journal_id, d.title, d.source_type, d.source_uri, d.version,
              d.status, d.created_at, d.updated_at,
              (SELECT COUNT(*) FROM rag_chunks c WHERE c.document_id = d.id) AS chunk_count
       FROM rag_documents d
       WHERE d.tenant_id = ?
         AND (? IS NULL OR d.journal_id IS NULL OR d.journal_id = ?)
       ORDER BY d.created_at DESC`,
    )
    .bind(tenantId, journalId, journalId)
    .all<RagDocumentRow>();

  return rows.results.map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    journalId: row.journal_id,
    title: row.title,
    sourceType: row.source_type,
    sourceUri: row.source_uri,
    version: row.version,
    status: row.status,
    chunkCount: row.chunk_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export async function deleteRagDocument(
  db: D1Database,
  tenantId: string,
  documentId: string,
): Promise<boolean> {
  const existing = await db
    .prepare('SELECT id FROM rag_documents WHERE id = ? AND tenant_id = ?')
    .bind(documentId, tenantId)
    .first<{ id: string }>();
  if (!existing) return false;

  await db.batch([
    db.prepare('DELETE FROM rag_chunks WHERE document_id = ? AND tenant_id = ?').bind(documentId, tenantId),
    db.prepare('DELETE FROM rag_documents WHERE id = ? AND tenant_id = ?').bind(documentId, tenantId),
  ]);
  return true;
}

export async function searchRag(
  db: D1Database,
  router: ModelRouter,
  input: RagSearchInput,
): Promise<RagSearchResponse> {
  const topKRaw = Number(input.topK ?? 6);
  const topK = Number.isFinite(topKRaw)
    ? Math.max(1, Math.min(Math.trunc(topKRaw), 20))
    : 6;
  const scanRaw = Number(input.scanLimit ?? 4000);
  const scanLimit = Number.isFinite(scanRaw)
    ? Math.max(50, Math.min(Math.trunc(scanRaw), 10000))
    : 4000;

  const rows = await db
    .prepare(
      `SELECT c.id AS chunk_id, c.document_id, c.section, c.page_start, c.page_end,
              c.content, c.embedding, d.title, d.journal_id
       FROM rag_chunks c
       JOIN rag_documents d ON d.id = c.document_id
       WHERE c.tenant_id = ?
         AND d.status = 'ready'
         AND (? IS NULL OR d.journal_id IS NULL OR d.journal_id = ?)
       ORDER BY c.created_at DESC
       LIMIT ?`,
    )
    .bind(input.tenantId, input.journalId, input.journalId, scanLimit)
    .all<RagChunkRow>();

  const queryTokens = new Set(tokenizeRag(input.query));
  let queryVector: number[] | null = null;

  if (router.canEmbed && queryTokens.size > 0) {
    const embedding = await router.embed([input.query]);
    queryVector = embedding?.vectors[0] ?? null;
  }

  const results: RagSearchResult[] = [];

  for (const row of rows.results) {
    const contentTokens = new Set(tokenizeRag(`${row.section ?? ''} ${row.content}`));
    let matched = 0;
    for (const token of queryTokens) {
      if (contentTokens.has(token)) matched += 1;
    }

    const queryCoverage = queryTokens.size ? matched / queryTokens.size : 0;
    const contentCoverage = contentTokens.size ? matched / contentTokens.size : 0;
    const lexicalScore = Math.min(1, queryCoverage * 0.8 + contentCoverage * 0.2);

    let semanticScore = 0;
    if (queryVector && row.embedding) {
      try {
        const vector = JSON.parse(row.embedding) as number[];
        semanticScore = cosine(queryVector, vector);
      } catch {
        semanticScore = 0;
      }
    }

    const score = semanticScore > 0 ? lexicalScore * 0.55 + semanticScore * 0.45 : lexicalScore;
    if (score < 0.03) continue;

    results.push({
      chunkId: row.chunk_id,
      documentId: row.document_id,
      title: row.title,
      journalId: row.journal_id,
      section: row.section,
      pageStart: row.page_start,
      pageEnd: row.page_end,
      content: row.content,
      score: Math.round(score * 1000) / 1000,
      lexicalScore,
      semanticScore,
    });
  }

  results.sort((a, b) => b.score - a.score);
  const top = results.slice(0, topK);
  const hasSemantic = top.some((result) => result.semanticScore > 0);
  const hasLexical = top.some((result) => result.lexicalScore > 0);

  return {
    retrieval: hasSemantic && hasLexical ? 'hybrid' : hasSemantic ? 'semantic' : 'lexical',
    results: top,
  };
}
