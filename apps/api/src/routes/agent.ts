import { Hono } from 'hono';
import type {
  AgentRunSummary,
  AgentToolTrace,
  EditorialAgentResponse,
  ManuscriptStatus,
  PolicyCitation,
  RagCitation,
  Recommendation,
  ReviewStatus,
} from '@vertex/shared';
import type { AppEnv } from '../types';
import { isEditorRole, roleInTenant } from '../lib/session';
import { requireTenantAccess, requireUser } from '../middleware/session';
import { createModelRouter } from '../lib/harness/model-router';
import { parseJsonObject } from '../lib/harness/json';
import { ToolRegistry } from '../lib/harness/registry';
import type { ToolContext } from '../lib/harness/registry';
import { runBoundedAgent, runWorkflow } from '../lib/harness/runner';
import type { WorkflowStep } from '../lib/harness/runner';
import { recordAgentRun } from '../lib/harness/audit';
import { searchPolicyCitations } from '../lib/rag/policy-search';
import { searchRag } from '../lib/rag/store';
import { lexicalMatch, tokenize } from '../lib/recommendation';

const agent = new Hono<AppEnv>();

const RECOMMENDATIONS: Recommendation[] = ['accept', 'minor_revision', 'major_revision', 'reject'];
const DECISION_INTENT =
  /(决定|decision|accept|reject|revision|录用|拒稿|修回|决定信|letter|接收|大修|小修)/i;
const REVIEWER_INTENT = /(审稿人|reviewer|推荐|邀请)/i;
const KNOWLEDGE_INTENT = /(知识库|文档|资料|pdf|knowledge|document|附件)/i;

const STATUS_LABEL_ZH: Record<ManuscriptStatus, string> = {
  draft: '草稿',
  submitted: '已投稿',
  under_review: '审理中',
  reviews_complete: '审稿完成',
  revision_requested: '需修回',
  accepted: '已录用',
  rejected: '已拒稿',
  published: '已发表',
};

const STATUS_LABEL_EN: Record<ManuscriptStatus, string> = {
  draft: 'draft',
  submitted: 'submitted',
  under_review: 'under review',
  reviews_complete: 'reviews complete',
  revision_requested: 'revision requested',
  accepted: 'accepted',
  rejected: 'rejected',
  published: 'published',
};

const REC_LABEL_ZH: Record<Recommendation, string> = {
  accept: '接收',
  minor_revision: '小修',
  major_revision: '大修',
  reject: '拒稿',
};

const REC_LABEL_EN: Record<Recommendation, string> = {
  accept: 'accept',
  minor_revision: 'minor revision',
  major_revision: 'major revision',
  reject: 'reject',
};

interface ManuscriptRow {
  id: string;
  tenant_id: string;
  journal_id: string;
  code: string;
  title: string;
  abstract: string;
  keywords: string;
  status: ManuscriptStatus;
  author_id: string;
  author_name: string;
  author_affiliation: string | null;
  journal_name: string;
}

interface ReviewRow {
  status: ReviewStatus;
  recommendation: Recommendation | null;
  comments: string | null;
  due_date: string | null;
  completed_at: string | null;
}

interface ReviewItemOutput {
  status: ReviewStatus;
  recommendation: Recommendation | null;
  comments: string | null;
  dueDate: string | null;
  completedAt: string | null;
}

interface ReviewsToolOutput {
  reviews: ReviewItemOutput[];
  total: number;
  completed: number;
  pending: number;
  counts: Record<Recommendation, number>;
}

interface CandidateRow {
  id: string;
  name: string;
  title: string | null;
  affiliation: string | null;
  expertise: string;
  recent_topics: string | null;
  active: number;
}

interface Candidate extends CandidateRow {
  score: number;
}

interface ManuscriptToolOutput {
  id: string;
  code: string;
  title: string;
  abstract: string;
  keywords: string;
  status: ManuscriptStatus;
  journalId: string;
  journalName: string;
}

interface PolicyToolOutput {
  citations: PolicyCitation[];
  retrieval: 'semantic' | 'lexical';
  journalNames: Record<string, string>;
}

interface KnowledgeToolOutput {
  results: RagCitation[];
  retrieval: 'hybrid' | 'lexical' | 'semantic';
}

interface ReviewerToolOutput {
  candidates: Candidate[];
}

interface AgentRunRow {
  id: string;
  tenant_id: string;
  manuscript_id: string | null;
  mode: string;
  intent: string | null;
  model: string | null;
  question: string;
  answer: string | null;
  suggested_decision: string | null;
  latency_ms: number | null;
  created_at: string;
  tools_json: string | null;
  actor_name: string | null;
}

function isChinese(text: string): boolean {
  return /[\u4e00-\u9fff]/.test(text);
}

function normalizeAffiliation(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function majorityDecision(counts: Record<Recommendation, number>): Recommendation | null {
  const max = Math.max(...Object.values(counts));
  if (max === 0) return null;
  const order: Recommendation[] = ['major_revision', 'minor_revision', 'accept', 'reject'];
  return order.find((decision) => counts[decision] === max) ?? null;
}

function recommendedAction(
  manuscript: ManuscriptRow,
  pending: number,
  suggested: Recommendation | null,
  zh: boolean,
): string {
  if (manuscript.status === 'accepted') {
    return zh ? '稿件已录用，下一步进入出版生产。' : 'The manuscript is accepted. Move it into production.';
  }
  if (manuscript.status === 'revision_requested') {
    return zh ? '等待作者修回；修回后重新评估。' : 'Wait for the revision and reassess it when it returns.';
  }
  if (manuscript.status === 'published') {
    return zh ? '稿件已发表，流程结束。' : 'The manuscript is published. No further action is needed.';
  }
  if (manuscript.status === 'rejected') {
    return zh ? '稿件已拒稿，流程结束。' : 'The manuscript was rejected. The workflow is complete.';
  }
  if (manuscript.status === 'submitted') {
    return zh ? '先邀请至少两位审稿人。' : 'Invite at least two reviewers first.';
  }
  if (pending > 0) {
    return zh
      ? '等待剩余审稿意见；如超过截止日期，可催审或改派审稿人。'
      : 'Wait for the remaining reviews; chase or reassign after the due date.';
  }
  if (suggested) {
    return zh
      ? `审稿已完成，可以进入编辑决定；多数意见偏向${REC_LABEL_ZH[suggested]}。`
      : `Reviews are complete. You can proceed to a decision; the reviews lean towards ${REC_LABEL_EN[suggested]}.`;
  }
  return zh ? '审稿已完成，可以进入编辑决定。' : 'Reviews are complete. You can proceed to a decision.';
}

function buildDraftLetter(
  manuscript: ManuscriptRow,
  decision: Recommendation,
  zh: boolean,
): string {
  if (zh) {
    const body: Record<Recommendation, string> = {
      accept: '我们很高兴地通知您，稿件已被接收，将进入出版生产流程。',
      minor_revision: '我们邀请您提交小修版本，并请逐条回复审稿意见。',
      major_revision: '我们邀请您提交大修版本，并请逐条回复审稿意见。',
      reject: '很遗憾，我们无法接收这篇稿件；希望审稿意见对您后续工作有帮助。',
    };
    return `尊敬的 ${manuscript.author_name}：\n\n感谢您向 ${manuscript.journal_name} 投稿《${manuscript.title}》。\n\n经编辑评估与同行评审，决定为：${REC_LABEL_ZH[decision]}。\n\n${body[decision]}\n\n完整审稿意见可在系统中查看。\n\n此致\n${manuscript.journal_name} 编辑部`;
  }

  const body: Record<Recommendation, string> = {
    accept: 'We are pleased to accept your manuscript for publication; it will now move into production.',
    minor_revision: 'We invite you to submit a minor revision and respond to the reviewer comments point by point.',
    major_revision: 'We invite you to submit a major revision and respond to the reviewer comments point by point.',
    reject: 'We regret that we cannot accept this manuscript for publication. We hope the reviewer comments are useful for your future work.',
  };
  return `Dear ${manuscript.author_name},\n\nThank you for submitting "${manuscript.title}" to ${manuscript.journal_name}.\n\nAfter editorial assessment and peer review, our decision is: ${REC_LABEL_EN[decision]}.\n\n${body[decision]}\n\nThe full reviewer comments are available in the system.\n\nSincerely,\nThe Editorial Office, ${manuscript.journal_name}`;
}

// The LLM never receives the author identity; personalize its draft locally.
function personalizeDraft(draft: string, authorName: string): string {
  return draft
    .replace(/Dear Author[,：:]?/gi, `Dear ${authorName},`)
    .replace(/尊敬的作者[:：]?/g, `尊敬的 ${authorName}：`);
}

function mapKnowledgeCitations(
  results: RagCitation[],
  journalNames: Map<string, string>,
): PolicyCitation[] {
  return results.map((result) => ({
    id: `rag:${result.chunkId}`,
    title: result.title,
    section: result.section ?? 'Document',
    journalId: result.journalId,
    journalName: result.journalId ? (journalNames.get(result.journalId) ?? null) : null,
    content: result.content,
    score: result.score,
  }));
}

function buildRegistry(manuscript: ManuscriptRow): ToolRegistry {
  const registry = new ToolRegistry();

  registry.register({
    name: 'manuscript.read',
    description: 'Read the manuscript metadata and abstract. Author identity is withheld.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    summarize: () => `${manuscript.code} · ${manuscript.status}`,
    async execute(): Promise<ManuscriptToolOutput> {
      return {
        id: manuscript.id,
        code: manuscript.code,
        title: manuscript.title,
        abstract: manuscript.abstract,
        keywords: manuscript.keywords,
        status: manuscript.status,
        journalId: manuscript.journal_id,
        journalName: manuscript.journal_name,
      };
    },
  });

  registry.register({
    name: 'reviews.read',
    description:
      'Read peer-review reports for this manuscript. Reviewer identities and confidential notes are withheld.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    summarize: (output) => {
      const typed = output as ReviewsToolOutput;
      return `${typed.completed}/${typed.total} reviews completed`;
    },
    async execute(ctx): Promise<ReviewsToolOutput> {
      const rows = await ctx.db
        .prepare(
          `SELECT status, recommendation, comments, due_date, completed_at
           FROM reviews
           WHERE manuscript_id = ?
           ORDER BY invited_at ASC`,
        )
        .bind(manuscript.id)
        .all<ReviewRow>();

      const reviews: ReviewItemOutput[] = rows.results.map((review) => ({
        status: review.status,
        recommendation: review.recommendation,
        comments: review.comments,
        dueDate: review.due_date,
        completedAt: review.completed_at,
      }));

      const counts: Record<Recommendation, number> = {
        accept: 0,
        minor_revision: 0,
        major_revision: 0,
        reject: 0,
      };
      for (const review of reviews) {
        if (review.status === 'completed' && review.recommendation) {
          counts[review.recommendation] += 1;
        }
      }

      const completed = reviews.filter((review) => review.status === 'completed').length;
      const pending = reviews.filter(
        (review) => review.status === 'invited' || review.status === 'accepted',
      ).length;

      return { reviews, total: reviews.length, completed, pending, counts };
    },
  });

  registry.register({
    name: 'policy.search',
    description: 'Search the journal and publisher policy corpus for relevant clauses.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Search query' } },
      additionalProperties: false,
    },
    summarize: (output) => `${(output as PolicyToolOutput).citations.length} clauses`,
    async execute(ctx, input): Promise<PolicyToolOutput> {
      const query = typeof input.query === 'string' && input.query.trim() ? input.query : ctx.question;
      const result = await searchPolicyCitations(ctx.db, ctx.router, {
        tenantId: ctx.tenantId,
        journalId: manuscript.journal_id,
        question: query,
      });
      return {
        citations: result.citations,
        retrieval: result.retrieval,
        journalNames: Object.fromEntries(result.journalNames),
      };
    },
  });

  registry.register({
    name: 'knowledge.search',
    description: 'Search uploaded knowledge-base documents for this tenant and journal.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Search query' } },
      additionalProperties: false,
    },
    summarize: (output) => `${(output as KnowledgeToolOutput).results.length} chunks`,
    async execute(ctx, input): Promise<KnowledgeToolOutput> {
      const query = typeof input.query === 'string' && input.query.trim() ? input.query : ctx.question;
      const result = await searchRag(ctx.db, ctx.router, {
        tenantId: ctx.tenantId,
        journalId: manuscript.journal_id,
        query,
        topK: 4,
      });
      return { results: result.results, retrieval: result.retrieval };
    },
  });

  registry.register({
    name: 'reviewers.recommend',
    description: 'Recommend eligible reviewers for this manuscript, excluding conflicts and existing assignments.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    summarize: (output) => `${(output as ReviewerToolOutput).candidates.length} candidates`,
    async execute(ctx): Promise<ReviewerToolOutput> {
      const rows = await ctx.db
        .prepare(
          `SELECT u.id, u.name, u.title, u.affiliation, p.expertise, p.recent_topics,
                  (SELECT COUNT(*) FROM reviews r
                    JOIN manuscripts m ON m.id = r.manuscript_id
                    WHERE r.reviewer_id = u.id AND m.tenant_id = ? AND r.status IN ('invited', 'accepted')) AS active
           FROM users u
           JOIN memberships mem ON mem.user_id = u.id AND mem.tenant_id = ? AND mem.role = 'reviewer'
           JOIN reviewer_profiles p ON p.user_id = u.id
           WHERE u.id <> ?
             AND NOT EXISTS (SELECT 1 FROM reviews rx WHERE rx.manuscript_id = ? AND rx.reviewer_id = u.id)
           GROUP BY u.id, u.name, u.title, u.affiliation, p.expertise, p.recent_topics
           ORDER BY active ASC, u.name ASC`,
        )
        .bind(manuscript.tenant_id, manuscript.tenant_id, manuscript.author_id, manuscript.id)
        .all<CandidateRow>();

      const manuscriptTokens = tokenize(
        `${manuscript.title} ${manuscript.abstract} ${manuscript.keywords}`,
      );
      const authorAffiliation = normalizeAffiliation(manuscript.author_affiliation);

      const candidates = rows.results
        .filter(
          (candidate) =>
            !authorAffiliation ||
            normalizeAffiliation(candidate.affiliation) !== authorAffiliation,
        )
        .map((candidate) => ({
          ...candidate,
          score: lexicalMatch(
            manuscriptTokens,
            `${candidate.expertise} ${candidate.recent_topics ?? ''}`,
          ).score,
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);

      return { candidates };
    },
  });

  return registry;
}

function buildPrompt(
  manuscript: ManuscriptRow,
  reviews: ReviewItemOutput[],
  citations: PolicyCitation[],
  candidates: Candidate[],
  question: string,
): string {
  const reviewContext = reviews
    .slice(0, 6)
    .map(
      (review, index) =>
        `[R${index + 1}] status=${review.status}, recommendation=${review.recommendation ?? 'none'}, comments=${(review.comments ?? '').slice(0, 1500)}`,
    )
    .join('\n\n');

  const context = citations
    .slice(0, 8)
    .map(
      (citation, index) =>
        `[P${index + 1}] ${citation.title} — ${citation.section}\n${citation.content.slice(0, 800)}`,
    )
    .join('\n\n');

  const reviewerContext =
    candidates.length > 0
      ? candidates
          .map(
            (candidate) =>
              `- ${candidate.name} (${candidate.affiliation ?? 'unknown'}); expertise: ${candidate.expertise}; match ${Math.round(candidate.score * 100)}%`,
          )
          .join('\n')
      : 'None requested.';

  return `Manuscript:
Code: ${manuscript.code}
Title: ${manuscript.title}
Journal: ${manuscript.journal_name}
Status: ${manuscript.status}
Author identity: withheld from this request.
Abstract: ${manuscript.abstract.slice(0, 2000)}
Keywords: ${manuscript.keywords}

Anonymised review reports (reviewer identities and confidential notes are withheld):
${reviewContext || 'No reviews yet.'}

Relevant policies and knowledge documents:
${context || 'None retrieved.'}

Suggested reviewers:
${reviewerContext}

Editor question: ${question}

Return JSON only with this shape:
{"answer": "concise analysis in the language of the question", "recommendedAction": "one concrete next step", "suggestedDecision": "accept | minor_revision | major_revision | reject | ", "draftLetter": "a decision letter draft if the question asks for one, otherwise empty. Address it to Dear Author."}`;
}

agent.post('/manuscripts/:id/agent', async (c) => {
  const started = Date.now();
  const user = requireUser(c);
  const manuscriptId = c.req.param('id');
  const body = (await c.req.json().catch(() => null)) as
    | { question?: string; mode?: string }
    | null;
  const question = body?.question?.trim() ?? '';
  if (question.length < 3 || question.length > 500) {
    return c.json({ error: 'invalid_question' }, 400);
  }
  const requestedMode = body?.mode === 'bounded' ? 'bounded' : 'workflow';

  const manuscript = await c.env.DB.prepare(
    `SELECT m.id, m.tenant_id, m.journal_id, m.code, m.title, m.abstract, m.keywords, m.status,
            m.author_id, u.name AS author_name, u.affiliation AS author_affiliation,
            j.name AS journal_name
     FROM manuscripts m
     JOIN journals j ON j.id = m.journal_id
     JOIN users u ON u.id = m.author_id
     WHERE m.id = ?`,
  )
    .bind(manuscriptId)
    .first<ManuscriptRow>();
  if (!manuscript) return c.json({ error: 'not_found' }, 404);

  const role = roleInTenant(user, manuscript.tenant_id);
  if (!isEditorRole(role)) return c.json({ error: 'forbidden' }, 403);

  const router = createModelRouter(c.env);
  const ctx: ToolContext = {
    db: c.env.DB,
    user,
    tenantId: manuscript.tenant_id,
    manuscriptId,
    question,
    router,
  };
  const registry = buildRegistry(manuscript);

  const decisionIntent = DECISION_INTENT.test(question);
  const reviewerIntent = REVIEWER_INTENT.test(question);
  const knowledgeIntent = KNOWLEDGE_INTENT.test(question);
  const zh = isChinese(question);
  const policyQuery = `${question} ${manuscript.title} ${manuscript.keywords}`;

  const steps: WorkflowStep[] = [
    { tool: 'manuscript.read' },
    { tool: 'reviews.read' },
    { tool: 'policy.search', input: { query: policyQuery } },
  ];
  if (knowledgeIntent) steps.push({ tool: 'knowledge.search', input: { query: question } });
  if (reviewerIntent) steps.push({ tool: 'reviewers.recommend' });

  const workflow = await runWorkflow(registry, ctx, steps);
  let traces = workflow.traces;

  const reviewsOutput = workflow.outputs['reviews.read'] as ReviewsToolOutput | undefined;
  const policyOutput = workflow.outputs['policy.search'] as PolicyToolOutput | undefined;
  const knowledgeOutput = workflow.outputs['knowledge.search'] as KnowledgeToolOutput | undefined;
  const reviewerOutput = workflow.outputs['reviewers.recommend'] as ReviewerToolOutput | undefined;

  const reviews = reviewsOutput?.reviews ?? [];
  const counts: Record<Recommendation, number> = reviewsOutput?.counts ?? {
    accept: 0,
    minor_revision: 0,
    major_revision: 0,
    reject: 0,
  };
  const pending = reviewsOutput?.pending ?? 0;
  const completed = reviewsOutput?.completed ?? 0;
  const suggested = majorityDecision(counts);
  const candidates = reviewerOutput?.candidates ?? [];

  const journalNames = new Map(Object.entries(policyOutput?.journalNames ?? {}));
  const citations = [
    ...(policyOutput?.citations ?? []),
    ...mapKnowledgeCitations(knowledgeOutput?.results ?? [], journalNames),
  ];

  const toolTraces: AgentToolTrace[] = traces.map((trace) => ({
    tool: trace.tool,
    summary: trace.summary,
  }));

  let response: EditorialAgentResponse = {
    mode: 'rule',
    intent: decisionIntent ? 'decision' : 'general',
    answer: (() => {
      const parts: string[] = [];
      if (zh) {
        parts.push(
          `稿件 ${manuscript.code}（${manuscript.title}）当前状态为「${STATUS_LABEL_ZH[manuscript.status]}」。`,
        );
        parts.push(
          reviews.length === 0
            ? '目前还没有审稿记录。'
            : `共 ${reviews.length} 位审稿人，${completed} 位已完成${pending > 0 ? `，${pending} 位待完成` : ''}。`,
        );
        if (completed > 0) {
          parts.push(
            `已完成意见：接收 ${counts.accept}、小修 ${counts.minor_revision}、大修 ${counts.major_revision}、拒稿 ${counts.reject}。`,
          );
        }
        if (candidates.length > 0) {
          parts.push(`候选审稿人：${candidates.map((candidate) => candidate.name).join('、')}。`);
        }
      } else {
        parts.push(
          `Manuscript ${manuscript.code} (${manuscript.title}) is currently ${STATUS_LABEL_EN[manuscript.status]}.`,
        );
        parts.push(
          reviews.length === 0
            ? 'No reviews have been recorded yet.'
            : `${completed} of ${reviews.length} reviews are complete${pending > 0 ? `, with ${pending} still pending` : ''}.`,
        );
        if (completed > 0) {
          parts.push(
            `Recommendations: accept ${counts.accept}, minor revision ${counts.minor_revision}, major revision ${counts.major_revision}, reject ${counts.reject}.`,
          );
        }
        if (candidates.length > 0) {
          parts.push(`Suggested reviewers: ${candidates.map((candidate) => candidate.name).join(', ')}.`);
        }
      }
      return parts.join(' ');
    })(),
    recommendedAction: recommendedAction(manuscript, pending, suggested, zh),
    suggestedDecision: decisionIntent ? suggested : null,
    draftLetter:
      decisionIntent && suggested && completed > 0
        ? buildDraftLetter(manuscript, suggested, zh)
        : null,
    tools: toolTraces,
    citations,
  };
  let model: string | null = null;

  if (requestedMode === 'bounded' && router.available) {
    const bounded = await runBoundedAgent({
      registry,
      ctx,
      system:
        'You are a read-only editorial assistant for an academic journal. Use only the supplied tools and data. Never invent facts. Never claim that an action was taken. The editor makes all final decisions. Do not include reviewer identities or confidential notes.',
      user: `Manuscript ${manuscript.code}. Editor question: ${question}`,
      maxSteps: 4,
    });

    const finalAnswer = bounded.final?.answer;
    if (typeof finalAnswer === 'string' && finalAnswer.trim()) {
      const final = bounded.final as Record<string, unknown>;
      const boundedPolicy = bounded.outputs['policy.search'] as PolicyToolOutput | undefined;
      const boundedKnowledge = bounded.outputs['knowledge.search'] as KnowledgeToolOutput | undefined;
      const boundedJournalNames = new Map(Object.entries(boundedPolicy?.journalNames ?? {}));
      const boundedCitations = [
        ...(boundedPolicy?.citations ?? policyOutput?.citations ?? []),
        ...mapKnowledgeCitations(
          boundedKnowledge?.results ?? knowledgeOutput?.results ?? [],
          boundedJournalNames,
        ),
      ];

      const finalSuggested =
        decisionIntent &&
        typeof final.suggestedDecision === 'string' &&
        RECOMMENDATIONS.includes(final.suggestedDecision as Recommendation)
          ? (final.suggestedDecision as Recommendation)
          : null;
      const finalDraft =
        decisionIntent &&
        typeof final.draftLetter === 'string' &&
        final.draftLetter.trim()
          ? personalizeDraft(final.draftLetter.trim(), manuscript.author_name)
          : null;

      response = {
        mode: 'generated',
        intent: decisionIntent ? 'decision' : 'general',
        answer: finalAnswer.trim(),
        recommendedAction:
          typeof final.recommendedAction === 'string' && final.recommendedAction.trim()
            ? final.recommendedAction.trim()
            : null,
        suggestedDecision: finalSuggested,
        draftLetter: finalDraft,
        tools: bounded.traces.map((trace) => ({ tool: trace.tool, summary: trace.summary })),
        citations: boundedCitations,
        model: bounded.model,
      };
      traces = bounded.traces;
      model = bounded.model;
    }
  }

  if (response.mode === 'rule' && router.available) {
    const result = await router.chat(
      [
        {
          role: 'system',
          content:
            'You are a read-only editorial assistant for an academic journal. Use only the supplied manuscript data, anonymised review reports, policy excerpts and reviewer suggestions. Never invent facts. Never claim that an action was taken. The editor makes all final decisions. Do not include reviewer identities or confidential notes.',
        },
        { role: 'user', content: buildPrompt(manuscript, reviews, citations, candidates, question) },
      ],
      { maxTokens: 900, temperature: 0.2 },
    );

    if (result) {
      const parsed = parseJsonObject(result.text);
      if (parsed && typeof parsed.answer === 'string' && parsed.answer.trim()) {
        const generatedSuggested =
          decisionIntent &&
          typeof parsed.suggestedDecision === 'string' &&
          RECOMMENDATIONS.includes(parsed.suggestedDecision as Recommendation)
            ? (parsed.suggestedDecision as Recommendation)
            : null;
        const generatedDraft =
          decisionIntent &&
          typeof parsed.draftLetter === 'string' &&
          parsed.draftLetter.trim()
            ? personalizeDraft(parsed.draftLetter.trim(), manuscript.author_name)
            : null;

        response = {
          mode: 'generated',
          intent: decisionIntent ? 'decision' : 'general',
          answer: parsed.answer.trim(),
          recommendedAction:
            typeof parsed.recommendedAction === 'string' && parsed.recommendedAction.trim()
              ? parsed.recommendedAction.trim()
              : null,
          suggestedDecision: generatedSuggested,
          draftLetter: generatedDraft,
          tools: toolTraces,
          citations,
          model: result.model,
        };
        model = result.model;
      }
    }
  }

  let runId: string | undefined;
  try {
    runId = await recordAgentRun(c.env.DB, {
      tenantId: manuscript.tenant_id,
      manuscriptId,
      actorId: user.id,
      mode: response.mode,
      intent: response.intent,
      model,
      question,
      answer: response.answer,
      suggestedDecision: response.suggestedDecision,
      draftLetter: response.draftLetter,
      tools: traces,
      citations: response.citations,
      latencyMs: Date.now() - started,
    });
  } catch (error) {
    console.error('agent audit write failed', error);
  }

  return c.json({ ...response, runId, model });
});

agent.get('/agent/runs', async (c) => {
  requireUser(c);
  const tenantId = c.req.query('tenantId');
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  const role = requireTenantAccess(c, tenantId);
  if (!isEditorRole(role)) return c.json({ error: 'forbidden' }, 403);

  const manuscriptId = c.req.query('manuscriptId') || null;
  const rows = await c.env.DB.prepare(
    `SELECT r.id, r.tenant_id, r.manuscript_id, r.mode, r.intent, r.model, r.question, r.answer,
            r.suggested_decision, r.latency_ms, r.created_at, r.tools_json, u.name AS actor_name
     FROM agent_runs r
     LEFT JOIN users u ON u.id = r.actor_id
     WHERE r.tenant_id = ?
       AND (? IS NULL OR r.manuscript_id = ?)
     ORDER BY r.created_at DESC
     LIMIT 20`,
  )
    .bind(tenantId, manuscriptId, manuscriptId)
    .all<AgentRunRow>();

  const runs: AgentRunSummary[] = rows.results.map((row) => {
    let tools: AgentToolTrace[] = [];
    try {
      const parsed: unknown = JSON.parse(row.tools_json ?? '[]');
      if (Array.isArray(parsed)) {
        tools = parsed
          .filter(
            (item): item is { tool: string; summary: string } =>
              Boolean(item) &&
              typeof item === 'object' &&
              typeof (item as { tool?: unknown }).tool === 'string' &&
              typeof (item as { summary?: unknown }).summary === 'string',
          )
          .map((item) => ({ tool: item.tool, summary: item.summary }));
      }
    } catch {
      tools = [];
    }

    return {
      id: row.id,
      tenantId: row.tenant_id,
      manuscriptId: row.manuscript_id,
      actorName: row.actor_name,
      mode: row.mode,
      intent: row.intent,
      model: row.model,
      question: row.question,
      answer: row.answer,
      suggestedDecision:
        row.suggested_decision &&
        RECOMMENDATIONS.includes(row.suggested_decision as Recommendation)
          ? (row.suggested_decision as Recommendation)
          : null,
      latencyMs: row.latency_ms,
      createdAt: row.created_at,
      tools,
    };
  });

  return c.json({ runs });
});

export default agent;
