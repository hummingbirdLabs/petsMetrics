import { tool } from 'ai';
import type { ToolSet } from 'ai';
import { z } from 'zod';
import type { ManuscriptStatus, Recommendation, Role } from '@vertex/shared';
import type { Env, SessionUser } from '../../types';
import { recordActivity } from '../activity';
import { lookupDoi, verifyReferences } from '../crossref';
import { chunkManuscript, loadManuscriptText, rerankChunks, selectChunks } from '../fulltext';
import type { ChunkDraft } from '../rag/chunk';
import type { ModelRouter } from '../harness/model-router';
import { expandPolicyQuery, lexicalMatch, tokenize } from '../recommendation';
import { searchPolicyCitations } from '../rag/policy-search';
import { searchRag, tokenizeRag } from '../rag/store';
import { isEditorRole } from '../session';

const RECOMMENDATIONS: Recommendation[] = ['accept', 'minor_revision', 'major_revision', 'reject'];
const CROSSREF_AGENT_LIMIT = 10;
const DECISION_STATUSES: ManuscriptStatus[] = [
  'submitted',
  'under_review',
  'reviews_complete',
  'revision_requested',
];
const NEXT_STATUS: Record<Recommendation, ManuscriptStatus> = {
  accept: 'accepted',
  minor_revision: 'revision_requested',
  major_revision: 'revision_requested',
  reject: 'rejected',
};
const RECOMMENDATION_LABEL: Record<Recommendation, string> = {
  accept: 'accept',
  minor_revision: 'minor revision',
  major_revision: 'major revision',
  reject: 'reject',
};

export interface AgentToolContext {
  env: Env;
  user: SessionUser;
  role: Role | null;
  tenantId: string;
  manuscriptId: string | null;
  router: ModelRouter;
}

interface ManuscriptRow {
  id: string;
  tenant_id: string;
  journal_id: string;
  author_id: string;
  code: string;
  title: string;
  abstract: string;
  keywords: string;
  status: ManuscriptStatus;
  article_type: string;
  journal_name: string;
  author_affiliation: string | null;
}

async function loadManuscript(
  ctx: AgentToolContext,
  manuscriptId: string | null,
): Promise<ManuscriptRow | null> {
  if (!manuscriptId) return null;

  const row = await ctx.env.DB.prepare(
    `SELECT m.id, m.tenant_id, m.journal_id, m.author_id, m.code, m.title, m.abstract, m.keywords,
            m.status, m.article_type, j.name AS journal_name, u.affiliation AS author_affiliation
     FROM manuscripts m
     JOIN journals j ON j.id = m.journal_id
     JOIN users u ON u.id = m.author_id
     WHERE m.id = ? AND m.tenant_id = ?`,
  )
    .bind(manuscriptId, ctx.tenantId)
    .first<ManuscriptRow>();

  if (!row) return null;
  if (isEditorRole(ctx.role)) return row;
  if (row.author_id === ctx.user.id) return row;

  const assignment = await ctx.env.DB.prepare(
    'SELECT 1 AS ok FROM reviews WHERE manuscript_id = ? AND reviewer_id = ? LIMIT 1',
  )
    .bind(row.id, ctx.user.id)
    .first<{ ok: number }>();

  return assignment ? row : null;
}

async function maybeCompleteReviews(
  ctx: AgentToolContext,
  manuscript: ManuscriptRow,
): Promise<void> {
  const pending = await ctx.env.DB.prepare(
    "SELECT COUNT(*) AS n FROM reviews WHERE manuscript_id = ? AND status IN ('invited', 'accepted')",
  )
    .bind(manuscript.id)
    .first<{ n: number }>();
  if ((pending?.n ?? 0) > 0) return;

  const completed = await ctx.env.DB.prepare(
    "SELECT COUNT(*) AS n FROM reviews WHERE manuscript_id = ? AND status = 'completed'",
  )
    .bind(manuscript.id)
    .first<{ n: number }>();
  if ((completed?.n ?? 0) === 0) return;

  const current = await ctx.env.DB.prepare('SELECT status FROM manuscripts WHERE id = ?')
    .bind(manuscript.id)
    .first<{ status: ManuscriptStatus }>();
  if (current?.status !== 'under_review') return;

  const now = new Date().toISOString();
  await ctx.env.DB.prepare(
    "UPDATE manuscripts SET status = 'reviews_complete', updated_at = ? WHERE id = ?",
  )
    .bind(now, manuscript.id)
    .run();

  await recordActivity(ctx.env.DB, {
    tenantId: manuscript.tenant_id,
    manuscriptId: manuscript.id,
    actorId: ctx.user.id,
    type: 'review_completed',
    message: `All peer reviews for ${manuscript.code} are complete. Ready for an editorial decision.`,
    createdAt: now,
  });
}

function mapCitation(citation: {
  id: string;
  title: string;
  section: string;
  journalId: string | null;
  journalName: string | null;
  content: string;
  score: number;
}) {
  return {
    id: citation.id,
    title: citation.title,
    section: citation.section,
    journalName: citation.journalName,
    content: citation.content.slice(0, 1_200),
    score: citation.score,
  };
}

export function buildAgentTools(ctx: AgentToolContext): ToolSet {
  const editor = isEditorRole(ctx.role);
  const reviewer = ctx.role === 'reviewer';
  const tools: ToolSet = {};

  // Per-run caches keyed by manuscript id. A Worker invocation has a small
  // subrequest budget shared by D1, R2 and Workers AI calls, so repeated tool
  // calls must not re-read the same manuscript row, text or chunks.
  const manuscriptCache = new Map<string, Promise<ManuscriptRow | null>>();
  const manuscriptFor = (manuscriptId: string): Promise<ManuscriptRow | null> => {
    let cached = manuscriptCache.get(manuscriptId);
    if (!cached) {
      cached = loadManuscript(ctx, manuscriptId);
      manuscriptCache.set(manuscriptId, cached);
    }
    return cached;
  };

  /**
   * A session may be bound to a manuscript, or the model may name one it found
   * through manuscript_list. Both paths are permission-checked by loadManuscript.
   */
  const resolveManuscript = async (manuscriptId?: string): Promise<ManuscriptRow> => {
    const target = manuscriptId?.trim() || ctx.manuscriptId;
    const manuscript = target ? await manuscriptFor(target) : null;
    if (!manuscript) {
      throw new Error(
        'no_accessible_manuscript: this session is not bound to a manuscript and no accessible manuscriptId was given. Call manuscript_list first, then pass its id as manuscriptId, or ask the user to bind a manuscript to this session.',
      );
    }
    return manuscript;
  };

  /** Write and review tools stay bound-session only. */
  const requireBoundManuscript = (): Promise<ManuscriptRow> => resolveManuscript();

  const textCache = new Map<string, Promise<string | null>>();
  const textFor = (manuscript: ManuscriptRow): Promise<string | null> => {
    let cached = textCache.get(manuscript.id);
    if (!cached) {
      cached = loadManuscriptText(ctx.env, manuscript.id, manuscript.tenant_id);
      textCache.set(manuscript.id, cached);
    }
    return cached;
  };

  const chunksCache = new Map<string, Promise<ChunkDraft[]>>();
  const chunksFor = (manuscript: ManuscriptRow): Promise<ChunkDraft[]> => {
    let cached = chunksCache.get(manuscript.id);
    if (!cached) {
      cached = (async () => {
        const text = await textFor(manuscript);
        if (!text) return [];
        return chunkManuscript(text, {
          maxChunks: 80,
          targetChars: 2_400,
          overlapChars: 200,
        });
      })();
      chunksCache.set(manuscript.id, cached);
    }
    return cached;
  };
  const chunkVectors = new Map<string, number[]>();

  tools['manuscript_list'] = tool({
    description:
      'List manuscripts the current user may access (authors: their own; reviewers: assigned; editors: the whole tenant). Call this when the session is not bound to a manuscript or the user says "my manuscript" without naming one.',
    inputSchema: z.object({}),
    execute: async () => {
      if (!ctx.role) return { boundManuscriptId: ctx.manuscriptId, manuscripts: [] };

      const conditions = ['m.tenant_id = ?'];
      const params: unknown[] = [ctx.tenantId];
      if (!editor) {
        if (reviewer) {
          conditions.push(
            'EXISTS (SELECT 1 FROM reviews rv WHERE rv.manuscript_id = m.id AND rv.reviewer_id = ?)',
          );
        } else {
          conditions.push('m.author_id = ?');
        }
        params.push(ctx.user.id);
      }

      const rows = await ctx.env.DB.prepare(
        `SELECT m.id, m.code, m.title, m.status, m.article_type, j.name AS journal_name,
                CASE WHEN EXISTS (
                  SELECT 1 FROM manuscript_files f
                  WHERE f.manuscript_id = m.id AND f.tenant_id = m.tenant_id
                    AND f.parse_status = 'ready' AND f.text_key IS NOT NULL
                ) OR EXISTS (
                  SELECT 1 FROM manuscript_text mt WHERE mt.manuscript_id = m.id
                ) THEN 1 ELSE 0 END AS has_full_text
         FROM manuscripts m
         JOIN journals j ON j.id = m.journal_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY m.updated_at DESC
         LIMIT 20`,
      )
        .bind(...params)
        .all<{
          id: string;
          code: string;
          title: string;
          status: ManuscriptStatus;
          article_type: string;
          journal_name: string;
          has_full_text: number;
        }>();

      return {
        boundManuscriptId: ctx.manuscriptId,
        manuscripts: rows.results.map((row) => ({
          id: row.id,
          code: row.code,
          title: row.title,
          status: row.status,
          articleType: row.article_type,
          journal: row.journal_name,
          hasFullText: row.has_full_text === 1,
        })),
      };
    },
  });

  tools['manuscript_read'] = tool({
    description:
      'Read manuscript metadata (code, title, abstract, keywords, status, article type, journal). Author identity is withheld. Pass manuscriptId from manuscript_list when the session is not bound to one.',
    inputSchema: z.object({
      manuscriptId: z
        .string()
        .min(1)
        .optional()
        .describe('Manuscript id from manuscript_list; omit to use the manuscript bound to this session'),
    }),
    execute: async ({ manuscriptId }) => {
      const manuscript = await resolveManuscript(manuscriptId);
      return {
        code: manuscript.code,
        title: manuscript.title,
        abstract: manuscript.abstract,
        keywords: manuscript.keywords,
        status: manuscript.status,
        articleType: manuscript.article_type,
        journal: manuscript.journal_name,
      };
    },
  });

  tools['manuscript_fulltext_search'] = tool({
    description:
      'Search the parsed full text of a manuscript. Returns section, page and raw excerpts. Use this for claims about the manuscript content. Pass manuscriptId from manuscript_list when the session is not bound to one.',
    inputSchema: z.object({
      query: z.string().min(2).max(500).describe('What to look for in the manuscript'),
      limit: z.number().int().min(1).max(8).optional(),
      manuscriptId: z
        .string()
        .min(1)
        .optional()
        .describe('Manuscript id from manuscript_list; omit to use the manuscript bound to this session'),
    }),
    execute: async ({ query, limit, manuscriptId }) => {
      const manuscript = await resolveManuscript(manuscriptId);
      const chunks = await chunksFor(manuscript);
      if (chunks.length === 0) return { available: false, retrieval: 'lexical', excerpts: [] };

      const queryTokens = new Set([...tokenizeRag(query), ...expandPolicyQuery(query)]);
      const candidates = selectChunks(chunks, queryTokens, {
        maxCandidates: limit ?? 6,
        broadSampling: true,
        lexicalTop: 6,
      });
      const retrieval = await rerankChunks(candidates, query, ctx.router, chunkVectors);
      const ranked = [...candidates]
        .sort((a, b) => b.score - a.score)
        .slice(0, limit ?? 6);

      return {
        available: true,
        retrieval,
        excerpts: ranked.map((chunk) => ({
          section: chunk.section,
          page: chunk.page,
          content: chunk.content.slice(0, 2_000),
          score: Math.round(chunk.score * 1000) / 1000,
        })),
      };
    },
  });

  tools['policy_search'] = tool({
    description:
      'Search journal and publisher policy. Returns policy clauses with title, section, journal and excerpt.',
    inputSchema: z.object({
      query: z.string().min(2).max(500),
    }),
    execute: async ({ query }) => {
      const manuscript = ctx.manuscriptId ? await manuscriptFor(ctx.manuscriptId) : null;
      const result = await searchPolicyCitations(ctx.env.DB, ctx.router, {
        tenantId: ctx.tenantId,
        journalId: manuscript?.journal_id ?? null,
        question: query,
      });
      return {
        retrieval: result.retrieval,
        citations: result.citations.slice(0, 5).map(mapCitation),
      };
    },
  });

  tools['knowledge_search'] = tool({
    description:
      'Search knowledge-base documents uploaded for this tenant or journal. Returns title, section, page and excerpt.',
    inputSchema: z.object({
      query: z.string().min(2).max(500),
    }),
    execute: async ({ query }) => {
      const manuscript = ctx.manuscriptId ? await manuscriptFor(ctx.manuscriptId) : null;
      const result = await searchRag(ctx.env.DB, ctx.router, {
        tenantId: ctx.tenantId,
        journalId: manuscript?.journal_id ?? null,
        query,
        topK: 5,
      });
      return {
        retrieval: result.retrieval,
        results: result.results.map((item) => ({
          title: item.title,
          section: item.section,
          pageStart: item.pageStart,
          pageEnd: item.pageEnd,
          content: item.content.slice(0, 1_200),
          score: item.score,
        })),
      };
    },
  });

  tools['crossref_lookup_doi'] = tool({
    description:
      'Resolve one DOI against Crossref. Returns title, authors, journal, year and whether Crossref reports a retraction. Use it before saying a reference exists or is valid.',
    inputSchema: z.object({
      doi: z.string().min(4).max(300).describe('DOI such as 10.1103/PhysRevLett.116.061102'),
    }),
    execute: async ({ doi }) => {
      const record = await lookupDoi(ctx.env, doi);
      return record ? { found: true, record } : { found: false, doi };
    },
  });

  tools['crossref_verify_references'] = tool({
    description:
      'Verify the reference list of the current manuscript against Crossref. Returns one status per reference: verified, matched (found by title), retracted, doi_mismatch or not_found, with DOI links and Crossref metadata. At most 10 references are checked per call.',
    inputSchema: z.object({
      limit: z
        .number()
        .int()
        .min(1)
        .max(20)
        .optional()
        .describe('How many references to check; values above 10 are capped at 10'),
    }),
    execute: async ({ limit }) => {
      const manuscript = await requireBoundManuscript();
      const text = await textFor(manuscript);
      if (!text) return { available: false, reason: 'full_text_missing' };
      // Every DOI lookup is one outbound fetch, and a Worker invocation has a
      // small subrequest budget shared with D1/R2/AI calls.
      const report = await verifyReferences(ctx.env, text, {
        limit: Math.min(limit ?? 5, CROSSREF_AGENT_LIMIT),
      });
      return { available: true, report };
    },
  });

  tools['reviews_read'] = tool({
    description:
      'Read peer-review reports visible to your role. Reviewer identities and confidential editor notes are withheld.',
    inputSchema: z.object({}),
    execute: async () => {
      const manuscript = await requireBoundManuscript();

      if (reviewer) {
        const rows = await ctx.env.DB.prepare(
          `SELECT status, recommendation, comments, confidential_note, completed_at
           FROM reviews
           WHERE manuscript_id = ? AND reviewer_id = ?
           ORDER BY invited_at DESC`,
        )
          .bind(manuscript.id, ctx.user.id)
          .all<{
            status: string;
            recommendation: string | null;
            comments: string | null;
            confidential_note: string | null;
            completed_at: string | null;
          }>();

        return {
          scope: 'own_review',
          reviews: rows.results.map((row) => ({
            status: row.status,
            recommendation: row.recommendation,
            comments: row.comments,
            confidentialNote: row.confidential_note,
            completedAt: row.completed_at,
          })),
        };
      }

      const rows = await ctx.env.DB.prepare(
        `SELECT status, recommendation, comments, completed_at
         FROM reviews
         WHERE manuscript_id = ? AND status = 'completed'
         ORDER BY invited_at ASC`,
      )
        .bind(manuscript.id)
        .all<{
          status: string;
          recommendation: string | null;
          comments: string | null;
          completed_at: string | null;
        }>();

      return {
        scope: editor ? 'all_anonymised' : 'completed_anonymised',
        reviews: rows.results.map((row) => ({
          status: row.status,
          recommendation: row.recommendation,
          comments: row.comments,
          completedAt: row.completed_at,
        })),
      };
    },
  });

  tools['decision_read'] = tool({
    description: 'Read the latest editorial decision letter for the current manuscript.',
    inputSchema: z.object({}),
    execute: async () => {
      if (reviewer) throw new Error('forbidden');
      const manuscript = await requireBoundManuscript();

      const decision = await ctx.env.DB.prepare(
        `SELECT decision, letter, created_at
         FROM decisions
         WHERE manuscript_id = ?
         ORDER BY created_at DESC
         LIMIT 1`,
      )
        .bind(manuscript.id)
        .first<{ decision: string; letter: string | null; created_at: string }>();

      return decision
        ? {
            decision: decision.decision,
            letter: decision.letter,
            createdAt: decision.created_at,
          }
        : { decision: null };
    },
  });

  tools['reviewers_recommend'] = tool({
    description:
      'Recommend eligible reviewers for this manuscript, excluding the author, existing assignments and same-affiliation conflicts.',
    inputSchema: z.object({}),
    execute: async () => {
      if (!editor) throw new Error('forbidden');
      const manuscript = await requireBoundManuscript();

      const rows = await ctx.env.DB.prepare(
        `SELECT u.id, u.name, u.affiliation, p.expertise, p.recent_topics,
                (SELECT COUNT(*) FROM reviews r
                  JOIN manuscripts m ON m.id = r.manuscript_id
                  WHERE r.reviewer_id = u.id AND m.tenant_id = ? AND r.status IN ('invited', 'accepted')) AS active
         FROM users u
         JOIN memberships mem ON mem.user_id = u.id AND mem.tenant_id = ? AND mem.role = 'reviewer'
         JOIN reviewer_profiles p ON p.user_id = u.id
         WHERE u.id <> ?
           AND NOT EXISTS (SELECT 1 FROM reviews rx WHERE rx.manuscript_id = ? AND rx.reviewer_id = u.id)
         GROUP BY u.id, u.name, u.affiliation, p.expertise, p.recent_topics
         ORDER BY active ASC, u.name ASC`,
      )
        .bind(ctx.tenantId, ctx.tenantId, manuscript.author_id, manuscript.id)
        .all<{
          id: string;
          name: string;
          affiliation: string | null;
          expertise: string;
          recent_topics: string | null;
          active: number;
        }>();

      const manuscriptTokens = tokenize(
        `${manuscript.title} ${manuscript.abstract} ${manuscript.keywords}`,
      );
      const authorAffiliation = (manuscript.author_affiliation ?? '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');

      return {
        candidates: rows.results
          .filter((candidate) => {
            const affiliation = (candidate.affiliation ?? '')
              .trim()
              .toLowerCase()
              .replace(/\s+/g, ' ');
            return !authorAffiliation || affiliation !== authorAffiliation;
          })
          .map((candidate) => ({
            id: candidate.id,
            name: candidate.name,
            affiliation: candidate.affiliation,
            expertise: candidate.expertise,
            active: candidate.active,
            score: lexicalMatch(
              manuscriptTokens,
              `${candidate.expertise} ${candidate.recent_topics ?? ''}`,
            ).score,
          }))
          .sort((a, b) => b.score - a.score)
          .slice(0, 5),
      };
    },
  });

  tools['review_accept'] = tool({
    description:
      'Accept the current review invitation. Use only when the user asks to accept the review.',
    inputSchema: z.object({}),
    execute: async () => {
      if (!reviewer) throw new Error('forbidden');
      const manuscript = await requireBoundManuscript();

      const review = await ctx.env.DB.prepare(
        `SELECT id, status
         FROM reviews
         WHERE manuscript_id = ? AND reviewer_id = ?
         ORDER BY invited_at DESC
         LIMIT 1`,
      )
        .bind(manuscript.id, ctx.user.id)
        .first<{ id: string; status: string }>();

      if (!review) throw new Error('review_not_found');
      if (review.status !== 'invited') return { ok: false, error: 'invalid_state' };

      const now = new Date().toISOString();
      await ctx.env.DB.prepare("UPDATE reviews SET status = 'accepted' WHERE id = ?")
        .bind(review.id)
        .run();
      await ctx.env.DB.prepare('UPDATE manuscripts SET updated_at = ? WHERE id = ?')
        .bind(now, manuscript.id)
        .run();
      await recordActivity(ctx.env.DB, {
        tenantId: manuscript.tenant_id,
        manuscriptId: manuscript.id,
        actorId: ctx.user.id,
        type: 'review_accepted',
        message: 'Review invitation accepted.',
        createdAt: now,
      });

      return { ok: true, reviewId: review.id, status: 'accepted' };
    },
  });

  tools['review_submit'] = tool({
    description:
      'Submit the current reviewer report directly. This writes to the database and completes the review. Use only when the user explicitly asks to submit the review.',
    inputSchema: z.object({
      recommendation: z.enum(['accept', 'minor_revision', 'major_revision', 'reject']),
      comments: z.string().min(10).max(10_000),
      confidentialNote: z.string().max(5_000).nullable().optional(),
    }),
    execute: async ({ recommendation, comments, confidentialNote }) => {
      if (!reviewer) throw new Error('forbidden');
      const manuscript = await requireBoundManuscript();

      const review = await ctx.env.DB.prepare(
        `SELECT id, status
         FROM reviews
         WHERE manuscript_id = ? AND reviewer_id = ?
         ORDER BY invited_at DESC
         LIMIT 1`,
      )
        .bind(manuscript.id, ctx.user.id)
        .first<{ id: string; status: string }>();

      if (!review) throw new Error('review_not_found');
      if (review.status !== 'accepted') return { ok: false, error: 'invalid_state' };

      const now = new Date().toISOString();
      await ctx.env.DB.prepare(
        `UPDATE reviews
         SET status = 'completed', recommendation = ?, comments = ?, confidential_note = ?, completed_at = ?
         WHERE id = ?`,
      )
        .bind(recommendation, comments.trim(), confidentialNote?.trim() || null, now, review.id)
        .run();

      await ctx.env.DB.prepare('UPDATE manuscripts SET updated_at = ? WHERE id = ?')
        .bind(now, manuscript.id)
        .run();

      await recordActivity(ctx.env.DB, {
        tenantId: manuscript.tenant_id,
        manuscriptId: manuscript.id,
        actorId: ctx.user.id,
        type: 'review_completed',
        message: `A review for ${manuscript.code} was completed with a ${RECOMMENDATION_LABEL[recommendation]} recommendation.`,
        createdAt: now,
      });

      await maybeCompleteReviews(ctx, manuscript);

      return { ok: true, reviewId: review.id, status: 'completed', recommendation };
    },
  });

  tools['review_invite'] = tool({
    description:
      'Invite a reviewer to the current manuscript directly. Use only when the user explicitly asks to invite someone. Reviewer IDs come from reviewers_recommend.',
    inputSchema: z.object({
      reviewerId: z.string().min(1),
      dueDate: z.string().max(40).nullable().optional(),
    }),
    execute: async ({ reviewerId, dueDate }) => {
      if (!editor) throw new Error('forbidden');
      const manuscript = await requireBoundManuscript();
      if (manuscript.status !== 'submitted' && manuscript.status !== 'under_review') {
        return { ok: false, error: 'invalid_state' };
      }

      const reviewerRow = await ctx.env.DB.prepare(
        `SELECT u.id, u.name
         FROM users u
         JOIN memberships m ON m.user_id = u.id
         WHERE u.id = ? AND m.tenant_id = ? AND m.role = 'reviewer'
         LIMIT 1`,
      )
        .bind(reviewerId, manuscript.tenant_id)
        .first<{ id: string; name: string }>();
      if (!reviewerRow) return { ok: false, error: 'invalid_reviewer' };

      const existing = await ctx.env.DB.prepare(
        "SELECT id FROM reviews WHERE manuscript_id = ? AND reviewer_id = ? AND status IN ('invited', 'accepted', 'completed')",
      )
        .bind(manuscript.id, reviewerId)
        .first<{ id: string }>();
      if (existing) return { ok: false, error: 'already_invited' };

      const now = new Date().toISOString();
      const reviewId = crypto.randomUUID();
      await ctx.env.DB.prepare(
        `INSERT INTO reviews (id, manuscript_id, reviewer_id, status, due_date, invited_at)
         VALUES (?, ?, ?, 'invited', ?, ?)`,
      )
        .bind(reviewId, manuscript.id, reviewerId, dueDate?.trim() || null, now)
        .run();

      await ctx.env.DB.prepare(
        `UPDATE manuscripts
         SET status = CASE WHEN status = 'submitted' THEN 'under_review' ELSE status END,
             updated_at = ?
         WHERE id = ?`,
      )
        .bind(now, manuscript.id)
        .run();

      await recordActivity(ctx.env.DB, {
        tenantId: manuscript.tenant_id,
        manuscriptId: manuscript.id,
        actorId: ctx.user.id,
        type: 'review_invited',
        message: `Review invitation sent to ${reviewerRow.name}.`,
        createdAt: now,
      });

      return { ok: true, reviewId, reviewerId, status: 'invited' };
    },
  });

  tools['decision_submit'] = tool({
    description:
      'Submit an editorial decision directly. This writes the decision, updates the manuscript status and adds an audit entry. Use only when the user explicitly asks to submit the decision.',
    inputSchema: z.object({
      decision: z.enum(['accept', 'minor_revision', 'major_revision', 'reject']),
      letter: z.string().max(10_000).nullable().optional(),
    }),
    execute: async ({ decision, letter }) => {
      if (!editor) throw new Error('forbidden');
      const manuscript = await requireBoundManuscript();
      if (!DECISION_STATUSES.includes(manuscript.status)) {
        return { ok: false, error: 'invalid_state' };
      }

      const now = new Date().toISOString();
      const letterText = letter?.trim() || null;
      await ctx.env.DB.prepare(
        `INSERT INTO decisions (id, manuscript_id, editor_id, decision, letter, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
        .bind(crypto.randomUUID(), manuscript.id, ctx.user.id, decision, letterText, now)
        .run();

      await ctx.env.DB.prepare(
        'UPDATE manuscripts SET status = ?, decided_at = ?, updated_at = ? WHERE id = ?',
      )
        .bind(NEXT_STATUS[decision], now, now, manuscript.id)
        .run();

      await recordActivity(ctx.env.DB, {
        tenantId: manuscript.tenant_id,
        manuscriptId: manuscript.id,
        actorId: ctx.user.id,
        type: 'decision',
        message: `Editorial decision issued for ${manuscript.code}: ${RECOMMENDATION_LABEL[decision]}.`,
        createdAt: now,
      });

      return {
        ok: true,
        decision,
        manuscriptStatus: NEXT_STATUS[decision],
      };
    },
  });

  return tools;
}
