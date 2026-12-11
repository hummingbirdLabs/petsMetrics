import { createDeepSeek } from '@ai-sdk/deepseek';
import { generateObject } from 'ai';
import { z } from 'zod';
import type {
  AgentToolTrace,
  PolicyCitation,
  ReviewEvidence,
  ReviewTaskDeliverable,
  ReviewTaskResponse,
} from '@vertex/shared';
import type { Env } from '../types';
import type { ModelRouter } from './harness/model-router';
import { parseJsonObject } from './harness/json';
import {
  chunkManuscript,
  loadManuscriptText,
  rerankChunks,
  selectChunks,
} from './fulltext';
import type { ManuscriptChunk } from './fulltext';
import { expandPolicyQuery } from './recommendation';
import { searchPolicyCitations } from './rag/policy-search';
import { searchRag } from './rag/store';
import { tokenizeRag } from './rag/store';

const MAX_DEEPSEEK_TIMEOUT_MS = 45_000;
const MAX_POLICY_SOURCES = 4;
const MAX_KNOWLEDGE_SOURCES = 3;
const MAX_EXCERPTS = 10;
const MAX_EXCERPT_CHARS = 2_400;

const reviewDraftSchema = z.object({
  recommendation: z.enum(['accept', 'minor_revision', 'major_revision', 'reject']),
  confidence: z.enum(['low', 'medium', 'high']),
  summary: z.string().min(20).max(2_000),
  strengths: z.array(z.string().min(3).max(600)).max(8),
  weaknesses: z.array(z.string().min(3).max(600)).max(10),
  questions: z.array(z.string().min(3).max(400)).max(8),
  comments: z.string().min(120).max(9_000),
  confidentialNote: z.string().max(2_000).nullable().optional(),
  evidence: z
    .array(
      z.object({
        quote: z.string().min(10).max(500),
        note: z.string().min(3).max(400),
      }),
    )
    .min(1)
    .max(12),
});

type ReviewDraftObject = z.infer<typeof reviewDraftSchema>;

export interface ReviewTaskManuscript {
  id: string;
  tenant_id: string;
  journal_id: string;
  code: string;
  title: string;
  abstract: string;
  keywords: string;
  status: string;
  article_type: string;
  journal_name: string;
}

interface OwnReview {
  status: string;
  recommendation: string | null;
  comments: string | null;
  confidential_note: string | null;
}

interface ReviewContext {
  manuscript: ReviewTaskManuscript;
  excerpts: ManuscriptChunk[];
  policies: PolicyCitation[];
  knowledge: Array<{ title: string; section: string | null; content: string }>;
  ownReview: OwnReview | null;
  retrieval: 'semantic' | 'lexical';
  toolTrace: AgentToolTrace[];
}

export interface ReviewTaskResult {
  deliverable: ReviewTaskDeliverable;
  mode: 'generated' | 'rule';
  provider: 'deepseek' | 'workers-ai' | 'rule';
  model: string | null;
  retrieval: 'semantic' | 'lexical';
  toolTrace: AgentToolTrace[];
  usage: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  } | null;
}

function languageName(locale: 'zh' | 'en'): string {
  return locale === 'zh' ? 'Chinese' : 'English';
}

function systemPrompt(locale: 'zh' | 'en'): string {
  return (
    'You are a peer-review assistant inside an academic journal editorial system. ' +
    'You are helping the assigned reviewer draft one review. Use ONLY the supplied manuscript excerpts, journal policy and knowledge-base excerpts. ' +
    'Every weakness must be grounded in a manuscript excerpt and cite it as [M1], [M2]. Cite journal policy as [P1], [P2] where relevant. ' +
    'Evidence quote values must be exact substrings of the supplied manuscript excerpts. Do not invent quotes, page numbers, data, experiments or references. ' +
    'Do not mention the author identity, other reviewers, or confidential editorial notes; none are provided. ' +
    'This is a draft, not a final decision: the reviewer will verify, edit and submit it. ' +
    `Write the review in ${languageName(locale)}. ` +
    'In comments, use these sections: Summary, Strengths, Major concerns, Minor concerns, Questions for the authors, Recommendation rationale.'
  );
}

function userPrompt(context: ReviewContext, instructions: string, locale: 'zh' | 'en'): string {
  const { manuscript } = context;

  const excerpts = context.excerpts
    .map(
      (chunk, index) =>
        `[M${index + 1}] ${chunk.section ?? 'Manuscript'}${chunk.page !== null ? `, page ${chunk.page}` : ''}\n${chunk.content.slice(0, MAX_EXCERPT_CHARS)}`,
    )
    .join('\n\n');

  const policies = context.policies
    .map(
      (citation, index) =>
        `[P${index + 1}] ${citation.title} — ${citation.section}\n${citation.content.slice(0, 900)}`,
    )
    .join('\n\n');

  const knowledge = context.knowledge
    .map(
      (item, index) =>
        `[K${index + 1}] ${item.title}${item.section ? ` — ${item.section}` : ''}\n${item.content.slice(0, 900)}`,
    )
    .join('\n\n');

  const ownNotes = context.ownReview
    ? [
        context.ownReview.comments ? `Existing review comments:\n${context.ownReview.comments.slice(0, 2_000)}` : '',
        context.ownReview.confidential_note
          ? `Existing confidential note:\n${context.ownReview.confidential_note.slice(0, 1_000)}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n')
    : '';

  return `Manuscript metadata:
Code: ${manuscript.code}
Title: ${manuscript.title}
Journal: ${manuscript.journal_name}
Article type: ${manuscript.article_type}
Status: ${manuscript.status}
Keywords: ${manuscript.keywords}
Abstract: ${manuscript.abstract.slice(0, 2_000)}

Reviewer instructions:
${instructions || (locale === 'zh' ? '无额外要求，按标准同行评审标准写。' : 'No extra instructions; use standard peer-review criteria.')}

${ownNotes ? `Reviewer's existing notes:\n${ownNotes}\n\n` : ''}Manuscript excerpts:
${excerpts || 'No full text excerpts available.'}

Journal policy:
${policies || 'No policy clauses retrieved.'}

Knowledge base:
${knowledge || 'No knowledge-base excerpts retrieved.'}

Return a rigorous, constructive review draft. In each weakness, cite the manuscript excerpt(s) it is based on, for example [M2]. The evidence array must quote exact text from the manuscript excerpts.`;
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function mapEvidence(
  items: ReviewDraftObject['evidence'],
  excerpts: ManuscriptChunk[],
): ReviewEvidence[] {
  const normalized = excerpts.map((chunk) => ({
    chunk,
    text: normalizeForMatch(chunk.content),
  }));
  const seen = new Set<string>();
  const evidence: ReviewEvidence[] = [];

  for (const item of items) {
    const quote = item.quote.trim();
    const needle = normalizeForMatch(quote);
    if (!needle || seen.has(needle)) continue;

    const match = normalized.find((entry) => entry.text.includes(needle));
    if (!match) continue;

    seen.add(needle);
    evidence.push({
      quote,
      section: match.chunk.section,
      page: match.chunk.page,
      note: item.note.trim().slice(0, 400),
    });

    if (evidence.length >= 8) break;
  }

  return evidence;
}

function toDeliverable(
  draft: ReviewDraftObject,
  context: ReviewContext,
  locale: 'zh' | 'en',
): ReviewTaskDeliverable {
  return {
    recommendation: draft.recommendation,
    confidence: draft.confidence,
    summary: draft.summary.trim(),
    strengths: draft.strengths.map((item) => item.trim()).filter(Boolean),
    weaknesses: draft.weaknesses.map((item) => item.trim()).filter(Boolean),
    questions: draft.questions.map((item) => item.trim()).filter(Boolean),
    comments: draft.comments.trim(),
    confidentialNote: draft.confidentialNote?.trim() || null,
    evidence: mapEvidence(draft.evidence, context.excerpts),
    citations: context.policies,
    disclaimer:
      locale === 'zh'
        ? '这是 AI 生成的审稿草稿，必须由审稿人核对原文、修改后提交；AI 不会直接提交审稿意见。'
        : 'This is an AI-generated review draft. The reviewer must verify it against the manuscript, edit it, and submit it; the AI never submits a review.',
  };
}

function buildRuleDeliverable(context: ReviewContext, locale: 'zh' | 'en'): ReviewTaskDeliverable {
  const zh = locale === 'zh';
  const abstract = context.manuscript.abstract.trim().slice(0, 700);
  const comments = zh
    ? `Summary\n${abstract}\n\nStrengths\n- 请结合全文补充。\n\nMajor concerns\n- 请结合全文补充，并标注对应原文。\n\nMinor concerns\n- 请补充。\n\nQuestions for the authors\n- 请补充。\n\nRecommendation rationale\n当前未配置 DeepSeek 或 Workers AI，无法生成完整审稿意见；这是规则草稿，请审稿人手动完成。`
    : `Summary\n${abstract}\n\nStrengths\n- Please complete based on the full text.\n\nMajor concerns\n- Please complete and cite the relevant manuscript text.\n\nMinor concerns\n- Please add.\n\nQuestions for the authors\n- Please add.\n\nRecommendation rationale\nDeepSeek and Workers AI are not configured, so a full review could not be generated. This is a rule-based skeleton; complete it manually.`;

  return {
    recommendation: null,
    confidence: 'low',
    summary: zh
      ? `${context.manuscript.title}：${abstract}`
      : `${context.manuscript.title}: ${abstract}`,
    strengths: [],
    weaknesses: [],
    questions: [],
    comments,
    confidentialNote: null,
    evidence: context.excerpts.slice(0, 5).map((chunk) => ({
      quote: chunk.content.slice(0, 300),
      section: chunk.section,
      page: chunk.page,
      note: zh ? '相关原文片段' : 'Relevant manuscript excerpt',
    })),
    citations: context.policies,
    disclaimer: zh
      ? '当前未配置 DeepSeek 或 Workers AI，返回的是规则草稿；必须由审稿人完整撰写并核对后再提交。'
      : 'DeepSeek and Workers AI are not configured. This is a rule-based skeleton; the reviewer must complete and verify it before submitting.',
  };
}

async function loadContext(
  env: Env,
  router: ModelRouter,
  manuscript: ReviewTaskManuscript,
  reviewerId: string,
  instructions: string,
): Promise<ReviewContext | null> {
  const fullText = await loadManuscriptText(env, manuscript.id, manuscript.tenant_id);
  if (!fullText) return null;

  const query = [
    manuscript.title,
    manuscript.keywords,
    instructions,
    'methodology results reproducibility statistics ethics data availability review criteria',
  ]
    .filter(Boolean)
    .join(' ');

  const chunks = chunkManuscript(fullText, {
    maxChunks: 80,
    targetChars: 2_400,
    overlapChars: 200,
  });
  const queryTokens = new Set([...tokenizeRag(query), ...expandPolicyQuery(query)]);
  const candidates = selectChunks(chunks, queryTokens, {
    maxCandidates: MAX_EXCERPTS,
    broadSampling: true,
    lexicalTop: 6,
  });
  const retrieval = await rerankChunks(candidates, query, router);
  const excerpts = [...candidates].sort((a, b) => b.score - a.score).slice(0, MAX_EXCERPTS);

  const policy = await searchPolicyCitations(env.DB, router, {
    tenantId: manuscript.tenant_id,
    journalId: manuscript.journal_id,
    question: query,
  });

  const knowledge = await searchRag(env.DB, router, {
    tenantId: manuscript.tenant_id,
    journalId: manuscript.journal_id,
    query,
    topK: MAX_KNOWLEDGE_SOURCES,
  });

  const ownReview = await env.DB.prepare(
    `SELECT status, recommendation, comments, confidential_note
     FROM reviews
     WHERE manuscript_id = ? AND reviewer_id = ?
     ORDER BY invited_at DESC
     LIMIT 1`,
  )
    .bind(manuscript.id, reviewerId)
    .first<OwnReview>();

  return {
    manuscript,
    excerpts,
    policies: policy.citations.slice(0, MAX_POLICY_SOURCES),
    knowledge: knowledge.results.map((result) => ({
      title: result.title,
      section: result.section,
      content: result.content,
    })),
    ownReview,
    retrieval,
    toolTrace: [
      { tool: 'manuscript.read', summary: `${manuscript.code} · ${manuscript.status}` },
      {
        tool: 'manuscript.fulltext.search',
        summary: `${chunks.length} chunks → ${excerpts.length} excerpts`,
      },
      { tool: 'policy.search', summary: `${policy.citations.length} clauses` },
      { tool: 'knowledge.search', summary: `${knowledge.results.length} chunks` },
      {
        tool: 'review.own.read',
        summary: ownReview ? `own review ${ownReview.status}` : 'own review not found',
      },
    ],
  };
}

async function generateWithDeepSeek(
  env: Env,
  context: ReviewContext,
  instructions: string,
  locale: 'zh' | 'en',
): Promise<{
  draft: ReviewDraftObject;
  model: string;
  usage: { inputTokens?: number; outputTokens?: number; totalTokens?: number };
} | null> {
  const apiKey = env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) return null;

  const modelId = env.DEEPSEEK_MODEL?.trim() || 'deepseek-chat';
  const deepseek = createDeepSeek({
    apiKey,
    baseURL: env.DEEPSEEK_BASE_URL?.trim() || undefined,
  });

  const result = await generateObject({
    model: deepseek(modelId),
    schema: reviewDraftSchema,
    schemaName: 'ReviewDraft',
    schemaDescription:
      'A structured peer-review draft with a recommendation, grounded concerns and exact manuscript quotes.',
    system: systemPrompt(locale),
    prompt: userPrompt(context, instructions, locale),
    maxOutputTokens: 3_000,
    temperature: 0.2,
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(MAX_DEEPSEEK_TIMEOUT_MS),
  });

  return {
    draft: result.object,
    model: modelId,
    usage: {
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      totalTokens: result.usage.totalTokens,
    },
  };
}

async function generateWithWorkersAi(
  router: ModelRouter,
  context: ReviewContext,
  instructions: string,
  locale: 'zh' | 'en',
): Promise<{ draft: ReviewDraftObject; model: string } | null> {
  if (!router.available) return null;

  const result = await router.chat(
    [
      {
        role: 'system',
        content: `${systemPrompt(locale)}\nReturn JSON only, matching this shape: {"recommendation":"accept|minor_revision|major_revision|reject","confidence":"low|medium|high","summary":"...","strengths":["..."],"weaknesses":["..."],"questions":["..."],"comments":"...","confidentialNote":null,"evidence":[{"quote":"exact quote from an excerpt","note":"..."}]}`,
      },
      { role: 'user', content: userPrompt(context, instructions, locale) },
    ],
    { maxTokens: 2_200, temperature: 0.2 },
  );

  if (!result) return null;

  const parsed = parseJsonObject(result.text);
  if (!parsed) return null;

  const validated = reviewDraftSchema.safeParse(parsed);
  if (!validated.success) return null;

  return { draft: validated.data, model: result.model };
}

function toResult(
  deliverable: ReviewTaskDeliverable,
  mode: 'generated' | 'rule',
  provider: 'deepseek' | 'workers-ai' | 'rule',
  model: string | null,
  context: ReviewContext,
  usage: { inputTokens?: number; outputTokens?: number; totalTokens?: number } | null,
): ReviewTaskResult {
  return {
    deliverable,
    mode,
    provider,
    model,
    retrieval: context.retrieval,
    toolTrace: context.toolTrace,
    usage,
  };
}

export async function generateReviewDraft(
  env: Env,
  router: ModelRouter,
  manuscript: ReviewTaskManuscript,
  reviewerId: string,
  locale: 'zh' | 'en',
  instructions: string,
): Promise<ReviewTaskResult | null> {
  const context = await loadContext(env, router, manuscript, reviewerId, instructions);
  if (!context) return null;

  if (env.DEEPSEEK_API_KEY?.trim()) {
    try {
      const generated = await generateWithDeepSeek(env, context, instructions, locale);
      if (generated) {
        return toResult(
          toDeliverable(generated.draft, context, locale),
          'generated',
          'deepseek',
          generated.model,
          context,
          generated.usage,
        );
      }
    } catch (error) {
      console.error('review task: DeepSeek generation failed', error);
    }
  }

  try {
    const fallback = await generateWithWorkersAi(router, context, instructions, locale);
    if (fallback) {
      return toResult(
        toDeliverable(fallback.draft, context, locale),
        'generated',
        'workers-ai',
        fallback.model,
        context,
        null,
      );
    }
  } catch (error) {
    console.error('review task: Workers AI fallback failed', error);
  }

  return toResult(buildRuleDeliverable(context, locale), 'rule', 'rule', null, context, null);
}

export function toReviewTaskResponse(
  result: ReviewTaskResult,
  taskId?: string,
): ReviewTaskResponse {
  return {
    ...result.deliverable,
    taskId,
    mode: result.mode,
    provider: result.provider,
    model: result.model,
    retrieval: result.retrieval,
    toolTrace: result.toolTrace,
  };
}
