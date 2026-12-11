import type { AuthorAskResponse, AuthorAskSource, ManuscriptStatus } from '@vertex/shared';
import type { Env } from '../types';
import type { ModelRouter } from './harness/model-router';
import { expandPolicyQuery } from './recommendation';
import { chunkManuscript, loadManuscriptText, rerankChunks, selectChunks } from './fulltext';
import { searchPolicyCitations } from './rag/policy-search';
import { tokenizeRag } from './rag/store';

const MAX_TEXT_SOURCES = 5;
const MAX_POLICY_SOURCES = 3;
const MAX_SOURCE_PREVIEW = 700;
const MAX_CONTEXT_CHARS = 2_800;

export interface AuthorAskManuscript {
  id: string;
  tenant_id: string;
  journal_id: string;
  author_id: string;
  title: string;
  abstract: string;
  keywords: string;
  status: ManuscriptStatus;
  article_type: string;
  submitted_at: string | null;
  journal_name: string;
}

export interface AuthorAskTurn {
  question: string;
  answer: string;
}

interface ContextItem {
  id: string;
  kind: AuthorAskSource['kind'];
  title: string;
  section: string | null;
  page: number | null;
  content: string;
  score: number;
}

function authorSystemPrompt(zh: boolean): string {
  return (
    'You are the author-facing assistant inside an academic journal submission system. ' +
    'The user is the author of the manuscript described below. Answer using ONLY the supplied metadata and numbered context items. ' +
    'Cite context items as [1], [2] where relevant. You may summarise the manuscript, explain journal policy, point out gaps or writing issues, ' +
    'explain anonymised reviewer comments and editorial decisions, and describe the next step in the workflow. ' +
    'Never reveal or guess reviewer identities, editor identities, confidential editorial notes or acceptance probabilities: that information is not provided and must not be invented. ' +
    'Do not promise acceptance or predict the final decision. If the context is missing something, say what is missing and suggest contacting the editorial office. ' +
    `Answer in ${zh ? 'Chinese' : 'English'}, regardless of the language of the context. Be concise, practical and constructive.`
  );
}

function isChinese(text: string): boolean {
  return /[\u4e00-\u9fff]/.test(text);
}

function buildContextItem(source: ContextItem): string {
  const meta = [
    source.kind,
    source.section ?? '',
    source.page !== null ? `page ${source.page}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  return `(${meta})\n${source.content.slice(0, MAX_CONTEXT_CHARS)}`;
}

function toSource(item: ContextItem): AuthorAskSource {
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    section: item.section,
    page: item.page,
    excerpt: item.content.slice(0, MAX_SOURCE_PREVIEW),
    score: item.score,
  };
}

export async function answerAuthorQuestion(
  env: Env,
  router: ModelRouter,
  manuscript: AuthorAskManuscript,
  question: string,
  history: AuthorAskTurn[] = [],
): Promise<AuthorAskResponse | null> {
  const fullText = await loadManuscriptText(env, manuscript.id, manuscript.tenant_id);
  if (!fullText) return null;

  const zh = isChinese(question);
  const retrievalQuery = history.length
    ? `${history[history.length - 1].question}\n${question}`
    : question;
  const queryTokens = new Set([
    ...tokenizeRag(retrievalQuery),
    ...expandPolicyQuery(retrievalQuery),
  ]);
  const chunks = chunkManuscript(fullText, {
    maxChunks: 80,
    targetChars: 2_400,
    overlapChars: 200,
  });
  const candidates = selectChunks(chunks, queryTokens, { maxCandidates: 8 });
  const retrieval = await rerankChunks(candidates, retrievalQuery, router);

  const topChunks = [...candidates]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_TEXT_SOURCES);

  const policy = await searchPolicyCitations(env.DB, router, {
    tenantId: manuscript.tenant_id,
    journalId: manuscript.journal_id,
    question: retrievalQuery,
  });

  const reviewRows = await env.DB.prepare(
    `SELECT id, recommendation, comments
     FROM reviews
     WHERE manuscript_id = ? AND status = 'completed'
       AND comments IS NOT NULL AND TRIM(comments) <> ''
     ORDER BY invited_at ASC
     LIMIT 3`,
  )
    .bind(manuscript.id)
    .all<{ id: string; recommendation: string | null; comments: string | null }>();

  const decision = await env.DB.prepare(
    `SELECT id, decision, letter
     FROM decisions
     WHERE manuscript_id = ?
     ORDER BY created_at DESC
     LIMIT 1`,
  )
    .bind(manuscript.id)
    .first<{ id: string; decision: string; letter: string | null }>();

  const contextItems: ContextItem[] = [];

  for (const chunk of topChunks) {
    contextItems.push({
      id: `ms_${manuscript.id}_${chunk.chunkIndex}`,
      kind: 'manuscript',
      title: manuscript.title,
      section: chunk.section,
      page: chunk.page,
      content: chunk.content,
      score: Math.round(chunk.score * 1000) / 1000,
    });
  }

  for (const citation of policy.citations.slice(0, MAX_POLICY_SOURCES)) {
    contextItems.push({
      id: citation.id,
      kind: 'policy',
      title: citation.title,
      section: citation.section,
      page: null,
      content: citation.content,
      score: citation.score,
    });
  }

  for (const review of reviewRows.results) {
    contextItems.push({
      id: review.id,
      kind: 'review',
      title: 'Anonymous reviewer comment',
      section: review.recommendation,
      page: null,
      content: review.comments ?? '',
      score: 0,
    });
  }

  if (decision?.letter?.trim()) {
    contextItems.push({
      id: decision.id,
      kind: 'decision',
      title: 'Editorial decision',
      section: decision.decision,
      page: null,
      content: decision.letter,
      score: 0,
    });
  }

  const sources = contextItems.map(toSource);
  const disclaimer = zh
    ? '回答基于你自己的稿件、期刊政策与匿名审稿意见；不会展示审稿人或编辑身份，也不能替代编辑决定。'
    : 'Answers are based on your own manuscript, journal policy and anonymised reviewer comments. Reviewer and editor identities are never shown, and this cannot replace an editorial decision.';

  if (!router.available || contextItems.length === 0) {
    return {
      mode: 'extractive',
      retrieval,
      answer: null,
      sources,
      model: null,
      disclaimer,
    };
  }

  const metadata = [
    `Title: ${manuscript.title}`,
    `Journal: ${manuscript.journal_name}`,
    `Article type: ${manuscript.article_type}`,
    `Status: ${manuscript.status}`,
    manuscript.submitted_at ? `Submitted at: ${manuscript.submitted_at}` : '',
    manuscript.keywords.trim() ? `Keywords: ${manuscript.keywords}` : '',
    `Abstract: ${manuscript.abstract}`,
  ]
    .filter(Boolean)
    .join('\n');

  const context = contextItems
    .map((item, index) => `[${index + 1}] ${buildContextItem(item)}`)
    .join('\n\n');

  const conversation = history.length
    ? `Previous conversation (most recent last):\n${history
        .map(
          (turn) =>
            `Author: ${turn.question}\nAssistant: ${turn.answer || '(no generated answer; retrieved excerpts were shown)'}`,
        )
        .join('\n\n')}\n\n`
    : '';

  const result = await router.chat(
    [
      { role: 'system', content: authorSystemPrompt(zh) },
      {
        role: 'user',
        content: `Manuscript metadata:\n${metadata}\n\n${conversation}Author question: ${question}\n\nAnswer language: ${zh ? 'Chinese' : 'English'}.\n\nContext:\n${context}`,
      },
    ],
    { maxTokens: 800, temperature: 0.2 },
  );

  if (!result) {
    return {
      mode: 'extractive',
      retrieval,
      answer: null,
      sources,
      model: null,
      disclaimer,
    };
  }

  return {
    mode: 'generated',
    retrieval,
    answer: result.text,
    sources,
    model: result.model,
    disclaimer,
  };
}
