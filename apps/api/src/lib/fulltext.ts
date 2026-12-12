import type { Env } from '../types';
import type { ModelRouter } from './harness/model-router';
import { cosine } from './recommendation';
import { chunkText } from './rag/chunk';
import type { ChunkDraft } from './rag/chunk';
import { tokenizeRag } from './rag/store';

export const MAX_MANUSCRIPT_TEXT = 600_000;

export interface ManuscriptChunk {
  chunkIndex: number;
  content: string;
  section: string | null;
  page: number | null;
  lexicalScore: number;
  semanticScore: number;
  score: number;
}

export interface ChunkSelectionOptions {
  maxCandidates?: number;
  lexicalTop?: number;
  /** Include evenly spaced chunks regardless of keyword match (broad review context). */
  broadSampling?: boolean;
}

/**
 * Load the parsed manuscript text: prefer the R2 extracted text for the latest
 * file version, then fall back to the legacy manuscript_text table.
 */
export async function loadManuscriptText(
  env: Env,
  manuscriptId: string,
  tenantId: string,
  maxChars = MAX_MANUSCRIPT_TEXT,
): Promise<string | null> {
  const fileRow = await env.DB.prepare(
    `SELECT text_key
     FROM manuscript_files
     WHERE manuscript_id = ? AND tenant_id = ?
     ORDER BY version DESC, created_at DESC
     LIMIT 1`,
  )
    .bind(manuscriptId, tenantId)
    .first<{ text_key: string | null }>();

  if (fileRow?.text_key) {
    const object = await env.MANUSCRIPTS.get(fileRow.text_key);
    if (object) {
      const text = (await object.text()).trim();
      if (text) return text.slice(0, maxChars);
    }
  }

  const row = await env.DB.prepare(
    'SELECT content FROM manuscript_text WHERE manuscript_id = ? AND tenant_id = ?',
  )
    .bind(manuscriptId, tenantId)
    .first<{ content: string }>();

  return row?.content?.trim() ? row.content.slice(0, maxChars) : null;
}

export function chunkManuscript(
  text: string,
  options: { maxChunks?: number; targetChars?: number; overlapChars?: number } = {},
): ChunkDraft[] {
  return chunkText(text, {
    targetChars: options.targetChars ?? 2_400,
    overlapChars: options.overlapChars ?? 200,
  }).slice(0, options.maxChunks ?? 80);
}

export function scoreLexical(queryTokens: Set<string>, content: string): number {
  if (queryTokens.size === 0) return 0;

  const contentTokens = new Set(tokenizeRag(content));
  let matched = 0;
  for (const token of queryTokens) {
    if (contentTokens.has(token)) matched += 1;
  }

  const queryCoverage = matched / queryTokens.size;
  const contentCoverage = contentTokens.size ? matched / contentTokens.size : 0;
  return Math.min(1, queryCoverage * 0.8 + contentCoverage * 0.2);
}

/**
 * Lexical candidate selection. Always keeps the opening and closing chunks so a
 * broad question still has intro/conclusion context, then adds the best keyword
 * matches. Broad mode samples the whole manuscript at even intervals, which is
 * what a review task needs (intro, methods, results, discussion, conclusion).
 */
export function selectChunks(
  chunks: ChunkDraft[],
  queryTokens: Set<string>,
  options: ChunkSelectionOptions = {},
): ManuscriptChunk[] {
  const maxCandidates = options.maxCandidates ?? 8;
  const lexicalTopCount = options.lexicalTop ?? 6;

  const scored: ManuscriptChunk[] = chunks.map((chunk) => {
    const lexicalScore = scoreLexical(
      queryTokens,
      `${chunk.section ?? ''}\n${chunk.content}`,
    );
    return {
      chunkIndex: chunk.chunkIndex,
      content: chunk.content,
      section: chunk.section,
      page: chunk.pageStart,
      lexicalScore,
      semanticScore: 0,
      score: lexicalScore,
    };
  });

  const chosen = new Map<number, ManuscriptChunk>();
  const add = (candidate: ManuscriptChunk) => chosen.set(candidate.chunkIndex, candidate);

  if (scored.length > 0) add(scored[0]);
  if (scored.length > 1) add(scored[scored.length - 1]);

  const lexicalTop = [...scored]
    .sort((a, b) => b.lexicalScore - a.lexicalScore)
    .slice(0, lexicalTopCount);

  for (const candidate of lexicalTop) {
    if (candidate.lexicalScore > 0.02) add(candidate);
  }

  if (options.broadSampling && scored.length > 0) {
    const slots = Math.max(2, Math.floor(maxCandidates / 2));
    for (let slot = 0; slot < slots && chosen.size < maxCandidates; slot += 1) {
      const index = Math.min(
        scored.length - 1,
        Math.round((slot * (scored.length - 1)) / Math.max(1, slots - 1)),
      );
      add(scored[index]);
    }
  } else if ((lexicalTop[0]?.lexicalScore ?? 0) < 0.05) {
    const step = Math.max(1, Math.floor(scored.length / 5));
    for (let index = 0; index < scored.length && chosen.size < 6; index += step) {
      add(scored[index]);
    }
  }

  return [...chosen.values()].slice(0, maxCandidates);
}

export async function rerankChunks(
  candidates: ManuscriptChunk[],
  query: string,
  router: ModelRouter,
  vectorCache?: Map<string, number[]>,
): Promise<'semantic' | 'lexical'> {
  if (!router.canEmbed || candidates.length === 0) return 'lexical';

  const queryEmbedding = await router.embed([query]);
  const queryVector = queryEmbedding?.vectors[0];
  if (!queryVector) return 'lexical';

  // Chunk embeddings can be reused by later searches in the same agent run,
  // which keeps the number of Workers AI subrequests down.
  const vectors = new Map<ManuscriptChunk, number[]>();
  if (vectorCache) {
    for (const candidate of candidates) {
      const cached = vectorCache.get(candidate.content);
      if (cached) vectors.set(candidate, cached);
    }
  }

  const missing = candidates.filter((candidate) => !vectors.has(candidate));
  if (missing.length > 0) {
    const documentEmbedding = await router.embed(
      missing.map((candidate) => candidate.content.slice(0, 4_000)),
    );
    if (!documentEmbedding) return 'lexical';

    missing.forEach((candidate, index) => {
      const vector = documentEmbedding.vectors[index];
      if (!vector) return;
      vectors.set(candidate, vector);
      vectorCache?.set(candidate.content, vector);
    });
  }

  let usedSemantic = false;
  for (const candidate of candidates) {
    const vector = vectors.get(candidate);
    if (!vector) continue;

    candidate.semanticScore = cosine(queryVector, vector);
    if (candidate.semanticScore > 0) usedSemantic = true;
    candidate.score = candidate.lexicalScore * 0.55 + candidate.semanticScore * 0.45;
  }

  return usedSemantic ? 'semantic' : 'lexical';
}
