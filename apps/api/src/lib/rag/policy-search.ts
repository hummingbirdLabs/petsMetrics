import type { PolicyCitation } from '@vertex/shared';
import { POLICY_CHUNKS } from '../../data/policies';
import type { ModelRouter } from '../harness/model-router';
import { cosine, expandPolicyQuery, lexicalMatchWithHeading } from '../recommendation';

// Per-isolate cache. Policy chunks are static, so embeddings are safe to reuse
// until the Worker instance is recycled.
const embeddingCache = new Map<string, number[]>();

export interface PolicySearchInput {
  tenantId: string;
  journalId: string | null;
  question: string;
}

export interface PolicySearchResult {
  citations: PolicyCitation[];
  retrieval: 'semantic' | 'lexical';
  journalNames: Map<string, string>;
  publisherName: string;
  chunkCount: number;
}

export async function searchPolicyCitations(
  db: D1Database,
  router: ModelRouter,
  input: PolicySearchInput,
): Promise<PolicySearchResult> {
  const journals = await db
    .prepare('SELECT id, name FROM journals WHERE tenant_id = ? ORDER BY name')
    .bind(input.tenantId)
    .all<{ id: string; name: string }>();
  const journalNames = new Map(journals.results.map((row) => [row.id, row.name]));

  const tenant = await db
    .prepare('SELECT name FROM tenants WHERE id = ?')
    .bind(input.tenantId)
    .first<{ name: string }>();
  const publisherName = tenant?.name ?? 'Publisher';

  const chunks = POLICY_CHUNKS.filter(
    (chunk) =>
      chunk.tenantId === input.tenantId &&
      (!input.journalId || chunk.journalId === null || chunk.journalId === input.journalId),
  );

  if (chunks.length === 0) {
    return { citations: [], retrieval: 'lexical', journalNames, publisherName, chunkCount: 0 };
  }

  const queryTokens = expandPolicyQuery(input.question);
  const lexical = chunks.map((chunk) => {
    const match = lexicalMatchWithHeading(
      queryTokens,
      `${chunk.title} ${chunk.section}`,
      chunk.content,
    );
    return { chunk, matched: match.matched, score: match.score };
  });

  let retrieval: 'semantic' | 'lexical' = 'lexical';
  let scored = lexical.map((item) => ({ ...item, finalScore: item.score }));

  if (router.canEmbed) {
    const queryEmbedding = await router.embed([input.question]);
    const queryVector = queryEmbedding?.vectors[0];

    if (queryEmbedding && queryVector && queryVector.length > 0) {
      const vectors: Array<number[] | null> = chunks.map(() => null);
      const missing: number[] = [];

      chunks.forEach((chunk, index) => {
        const cached = embeddingCache.get(`${queryEmbedding.model}:${chunk.id}`);
        if (cached && cached.length === queryVector.length) {
          vectors[index] = cached;
        } else {
          missing.push(index);
        }
      });

      for (let start = 0; start < missing.length; start += 16) {
        const batch = missing.slice(start, start + 16);
        const result = await router.embed(
          batch.map((index) => {
            const chunk = chunks[index];
            return `${chunk.title}. ${chunk.section}. ${chunk.content}`;
          }),
        );
        if (!result) continue;
        batch.forEach((chunkIndex, offset) => {
          const vector = result.vectors[offset];
          if (!vector) return;
          vectors[chunkIndex] = vector;
          embeddingCache.set(`${result.model}:${chunks[chunkIndex].id}`, vector);
        });
      }

      scored = lexical.map((item, index) => ({
        ...item,
        finalScore: cosine(queryVector, vectors[index] ?? []),
      }));
      retrieval = 'semantic';
    }
  }

  const ranked = [...scored].sort((a, b) => b.finalScore - a.finalScore).slice(0, 4);

  const citations: PolicyCitation[] = ranked.map((item) => ({
    id: item.chunk.id,
    title: item.chunk.title,
    section: item.chunk.section,
    journalId: item.chunk.journalId,
    journalName: item.chunk.journalId
      ? (journalNames.get(item.chunk.journalId) ?? null)
      : publisherName,
    content: item.chunk.content,
    score: Math.round(item.finalScore * 1000) / 1000,
  }));

  return { citations, retrieval, journalNames, publisherName, chunkCount: chunks.length };
}
