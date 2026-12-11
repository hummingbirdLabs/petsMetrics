import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { isEditorRole, roleInTenant } from '../lib/session';
import { requireUser } from '../middleware/session';
import { cosine, lexicalMatch, tokenize } from '../lib/recommendation';

const recommendations = new Hono<AppEnv>();

const EMBEDDING_MODEL = '@cf/baai/bge-m3';

interface ManuscriptRow {
  id: string;
  tenant_id: string;
  title: string;
  abstract: string;
  keywords: string;
  author_id: string;
  author_affiliation: string | null;
}

interface CandidateRow {
  id: string;
  name: string;
  title: string | null;
  affiliation: string | null;
  expertise: string;
  recent_topics: string | null;
  embedding: string | null;
  embedding_model: string | null;
  active: number;
}

interface ExistingReviewRow {
  reviewer_id: string;
}

function normalizeAffiliation(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

recommendations.get('/manuscripts/:id/recommendations', async (c) => {
  const user = requireUser(c);
  const manuscriptId = c.req.param('id');

  const manuscript = await c.env.DB.prepare(
    `SELECT m.id, m.tenant_id, m.title, m.abstract, m.keywords, m.author_id,
            u.affiliation AS author_affiliation
     FROM manuscripts m
     JOIN users u ON u.id = m.author_id
     WHERE m.id = ?`,
  )
    .bind(manuscriptId)
    .first<ManuscriptRow>();
  if (!manuscript) return c.json({ error: 'not_found' }, 404);

  const role = roleInTenant(user, manuscript.tenant_id);
  if (!isEditorRole(role)) return c.json({ error: 'forbidden' }, 403);

  const candidates = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.title, u.affiliation,
            p.expertise, p.recent_topics, p.embedding, p.embedding_model,
            (SELECT COUNT(*) FROM reviews r
              JOIN manuscripts m2 ON m2.id = r.manuscript_id
              WHERE r.reviewer_id = u.id AND m2.tenant_id = ? AND r.status IN ('invited', 'accepted')) AS active
     FROM users u
     JOIN memberships mem ON mem.user_id = u.id AND mem.tenant_id = ? AND mem.role = 'reviewer'
     JOIN reviewer_profiles p ON p.user_id = u.id
     WHERE u.id <> ?
     GROUP BY u.id, u.name, u.title, u.affiliation, p.expertise, p.recent_topics, p.embedding, p.embedding_model
     ORDER BY active ASC, u.name ASC`,
  )
    .bind(manuscript.tenant_id, manuscript.tenant_id, manuscript.author_id)
    .all<CandidateRow>();

  const existing = await c.env.DB.prepare(
    'SELECT reviewer_id FROM reviews WHERE manuscript_id = ?',
  )
    .bind(manuscriptId)
    .all<ExistingReviewRow>();
  const assigned = new Set(existing.results.map((row) => row.reviewer_id));

  const authorAffiliation = normalizeAffiliation(manuscript.author_affiliation);
  const queryText = `${manuscript.title}\n${manuscript.abstract}\n${manuscript.keywords}`;
  const queryTokens = tokenize(queryText);

  const excluded: {
    id: string;
    name: string;
    reason: 'already_assigned' | 'conflict' | 'self';
  }[] = [];
  const eligible: CandidateRow[] = [];

  for (const candidate of candidates.results) {
    if (candidate.id === manuscript.author_id) {
      excluded.push({ id: candidate.id, name: candidate.name, reason: 'self' });
      continue;
    }
    if (assigned.has(candidate.id)) {
      excluded.push({ id: candidate.id, name: candidate.name, reason: 'already_assigned' });
      continue;
    }
    if (
      authorAffiliation &&
      normalizeAffiliation(candidate.affiliation) === authorAffiliation
    ) {
      excluded.push({ id: candidate.id, name: candidate.name, reason: 'conflict' });
      continue;
    }
    eligible.push(candidate);
  }

  const lexical = eligible.map((candidate) => {
    const profileText = `${candidate.expertise} ${candidate.recent_topics ?? ''}`;
    const match = lexicalMatch(queryTokens, profileText);
    return { candidate, matched: match.matched, score: match.score };
  });

  let method: 'semantic' | 'lexical' = 'lexical';
  let scored = lexical.map((item) => ({ ...item, finalScore: item.score }));

  if (c.env.AI && eligible.length > 0) {
    try {
      const ai = c.env.AI;
      const queryResult = await ai.run(EMBEDDING_MODEL, { text: [queryText] });
      const queryVector = queryResult.data?.[0];
      if (!queryVector || queryVector.length === 0) throw new Error('empty query embedding');

      const vectors: number[][] = [];
      const missing: number[] = [];

      eligible.forEach((candidate, index) => {
        if (candidate.embedding_model === EMBEDDING_MODEL && candidate.embedding) {
          try {
            const parsed: unknown = JSON.parse(candidate.embedding);
            if (
              Array.isArray(parsed) &&
              parsed.length === queryVector.length &&
              parsed.every((value) => typeof value === 'number')
            ) {
              vectors[index] = parsed as number[];
              return;
            }
          } catch {
            // Recompute below.
          }
        }
        missing.push(index);
      });

      if (missing.length > 0) {
        const profileResult = await ai.run(EMBEDDING_MODEL, {
          text: missing.map((index) => {
            const candidate = eligible[index];
            return `${candidate.name}. ${candidate.expertise}. ${candidate.recent_topics ?? ''}`;
          }),
        });
        const profileVectors = profileResult.data ?? [];
        const updates: D1PreparedStatement[] = [];
        const now = new Date().toISOString();

        missing.forEach((candidateIndex, vectorIndex) => {
          const vector = profileVectors[vectorIndex];
          if (!vector) return;
          vectors[candidateIndex] = vector;
          updates.push(
            c.env.DB.prepare(
              'UPDATE reviewer_profiles SET embedding = ?, embedding_model = ?, updated_at = ? WHERE user_id = ?',
            ).bind(JSON.stringify(vector), EMBEDDING_MODEL, now, eligible[candidateIndex].id),
          );
        });

        if (updates.length > 0) await c.env.DB.batch(updates);
      }

      scored = lexical.map((item, index) => ({
        ...item,
        finalScore: cosine(queryVector, vectors[index] ?? []),
      }));
      method = 'semantic';
    } catch (error) {
      console.error('reviewer recommendation embedding failed', error);
    }
  }

  const result = scored
    .map((item) => {
      const expertisePhrases = item.candidate.expertise
        .split(/[;,]/)
        .map((value) => value.trim())
        .filter(Boolean);
      const matchedTokens = new Set(item.matched);
      const matchedPhrases = expertisePhrases.filter((phrase) =>
        [...tokenize(phrase)].some((token) => matchedTokens.has(token)),
      );
      const reasons =
        matchedPhrases.length > 0 ? matchedPhrases.slice(0, 3) : expertisePhrases.slice(0, 2);
      return {
        id: item.candidate.id,
        name: item.candidate.name,
        title: item.candidate.title,
        affiliation: item.candidate.affiliation,
        score: Math.round(item.finalScore * 1000) / 1000,
        reasons,
        active: item.candidate.active,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  return c.json({ method, recommendations: result, excluded });
});

export default recommendations;
