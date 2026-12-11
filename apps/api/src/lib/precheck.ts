import type {
  PrecheckResponse,
  PrecheckSignal,
  PrecheckStats,
  PrecheckVerdict,
} from '@vertex/shared';
import type { ModelRouter } from './harness/model-router';
import { parseJsonObject } from './harness/json';
import { chunkText } from './rag/chunk';

const TEMPLATE_PHRASES = [
  'in conclusion',
  'it is important to note',
  'it is worth noting',
  'delve into',
  'pivotal',
  'underscore',
  'testament',
  'seamless',
  '综上所述',
  '值得注意的是',
  '总而言之',
  '赋能',
  '助力',
  '深度融合',
  '全面提升',
  '在当今',
];

function isChinese(text: string): boolean {
  return /[\u4e00-\u9fff]/.test(text);
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/(?<=[.!?。！？])\s*/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 15);
}

function normalizeSentence(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
}

function countWords(text: string): number {
  const ascii = text.match(/[A-Za-z0-9]+/g)?.length ?? 0;
  const cjk = text.match(/[\u4e00-\u9fff]/g)?.length ?? 0;
  return ascii + cjk;
}

function computeStats(text: string): PrecheckStats {
  const sentences = splitSentences(text);
  const words = countWords(text);
  const normalized = sentences.map(normalizeSentence).filter(Boolean);
  const counts = new Map<string, number>();
  for (const sentence of normalized) {
    counts.set(sentence, (counts.get(sentence) ?? 0) + 1);
  }
  const duplicates = [...counts.values()].filter((count) => count > 1).reduce((sum, count) => sum + count - 1, 0);
  const repeatedSentenceRatio = normalized.length ? duplicates / normalized.length : 0;
  const templateHits = TEMPLATE_PHRASES.reduce(
    (sum, phrase) => sum + (text.toLowerCase().split(phrase.toLowerCase()).length - 1),
    0,
  );

  return {
    charCount: text.length,
    wordCount: words,
    sentenceCount: sentences.length,
    avgSentenceLength: sentences.length ? Math.round((words / sentences.length) * 10) / 10 : 0,
    repeatedSentenceRatio: Math.round(repeatedSentenceRatio * 1000) / 1000,
    templateHits,
    chunkCount: chunkText(text, { targetChars: 4000, overlapChars: 200 }).length,
  };
}

function heuristicSignals(text: string, stats: PrecheckStats, zh: boolean): PrecheckSignal[] {
  const signals: PrecheckSignal[] = [];
  const sentences = splitSentences(text);
  const groups = new Map<string, string[]>();

  for (const sentence of sentences) {
    const key = normalizeSentence(sentence);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(sentence);
    groups.set(key, list);
  }

  for (const group of groups.values()) {
    if (group.length < 2 || signals.length >= 4) continue;
    signals.push({
      quote: group[0].slice(0, 260),
      reason: zh
        ? `同一句/近似句出现 ${group.length} 次，可能是复制或模板化写作。`
        : `The same or near-identical sentence appears ${group.length} times, which may indicate copying or templated writing.`,
      confidence: group.length >= 3 ? 'high' : 'medium',
    });
  }

  for (const phrase of TEMPLATE_PHRASES) {
    if (signals.length >= 8) break;
    const lower = text.toLowerCase();
    const index = lower.indexOf(phrase.toLowerCase());
    if (index < 0) continue;
    const sentence =
      sentences.find((item) => item.toLowerCase().includes(phrase.toLowerCase())) ??
      text.slice(Math.max(0, index - 80), index + 180);
    signals.push({
      quote: sentence.slice(0, 260),
      reason: zh
        ? `出现常见模板化表达「${phrase}」；这只是风格提示，不能证明 AI 写作。`
        : `Contains the common template phrase "${phrase}"; this is a style signal, not proof of AI authorship.`,
      confidence: 'low',
    });
  }

  if (stats.avgSentenceLength > 26 && stats.sentenceCount > 6) {
    signals.push({
      quote: sentences[0]?.slice(0, 260) ?? '',
      reason: zh
        ? `平均句长约 ${stats.avgSentenceLength} 词，句式偏长且均匀；需要人工判断是否符合作者风格。`
        : `Average sentence length is about ${stats.avgSentenceLength} words and unusually uniform; check whether this matches the author's style.`,
      confidence: 'low',
    });
  }

  return signals.slice(0, 8);
}

function heuristicVerdict(stats: PrecheckStats): PrecheckVerdict {
  const templateDensity = stats.wordCount ? (stats.templateHits / stats.wordCount) * 1000 : 0;
  if (stats.repeatedSentenceRatio > 0.25 || templateDensity > 10) return 'high';
  if (stats.repeatedSentenceRatio > 0.1 || templateDensity > 5) return 'medium';
  return 'low';
}

function extractiveSummary(text: string, zh: boolean): string {
  const sentences = splitSentences(text);
  const preview = sentences.slice(0, 3).join(' ');
  const prefix = zh
    ? `全文约 ${text.length} 字符；未配置 AI 时仅提供抽取式摘要。`
    : `The manuscript has about ${text.length} characters; without AI this is an extractive summary only.`;
  return `${prefix}\n\n${preview || text.slice(0, 400)}`;
}

function normalizeVerdict(value: unknown): PrecheckVerdict | null {
  return value === 'low' || value === 'medium' || value === 'high' ? value : null;
}

function normalizeAiSignals(value: unknown): PrecheckSignal[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      quote: typeof item.quote === 'string' ? item.quote.slice(0, 300) : '',
      reason: typeof item.reason === 'string' ? item.reason : '',
      confidence: normalizeVerdict(item.confidence) ?? 'low',
    }))
    .filter((item) => item.quote && item.reason)
    .slice(0, 8);
}

export interface PrecheckAnalysis {
  mode: 'generated' | 'heuristic';
  model: string | null;
  summary: string;
  signals: PrecheckSignal[];
  verdict: PrecheckVerdict;
  stats: PrecheckStats;
  disclaimer: string;
}

export async function analyzeManuscript(
  text: string,
  focus: 'summary' | 'style' | 'both',
  router: ModelRouter,
): Promise<PrecheckAnalysis> {
  const zh = isChinese(text);
  const stats = computeStats(text);
  const signals = heuristicSignals(text, stats, zh);
  const verdict = heuristicVerdict(stats);
  const fallbackSummary = extractiveSummary(text, zh);
  const disclaimer = zh
    ? 'AI 写作痕迹判断是启发式辅助，不能证明稿件由 AI 生成，也不能替代查重；所有结果必须由审稿人人工复核。'
    : 'AI-writing signals are heuristic assistance. They cannot prove AI authorship or replace plagiarism checks, and all findings require human review.';

  if (!router.available) {
    return {
      mode: 'heuristic',
      model: null,
      summary: fallbackSummary,
      signals,
      verdict,
      stats,
      disclaimer,
    };
  }

  try {
    const chunks = chunkText(text, { targetChars: 5000, overlapChars: 200 }).slice(0, 8);
    const sectionSummaries: string[] = [];

    for (const chunk of chunks) {
      const result = await router.chat(
        [
          {
            role: 'system',
            content:
              'You are an editorial pre-check assistant. Summarize the supplied section in 2-3 sentences. Also note any sentences that look repetitive, template-like or unusually generic. Do not claim AI authorship. Return plain text.',
          },
          { role: 'user', content: chunk.content.slice(0, 6000) },
        ],
        { maxTokens: 260, temperature: 0.1 },
      );
      if (result) sectionSummaries.push(result.text);
    }

    if (sectionSummaries.length > 0) {
      const prompt = `Section summaries:
${sectionSummaries.map((summary, index) => `[S${index + 1}] ${summary}`).join('\n\n')}

Heuristic statistics:
- characters: ${stats.charCount}
- words: ${stats.wordCount}
- sentences: ${stats.sentenceCount}
- average sentence length: ${stats.avgSentenceLength} words
- repeated sentence ratio: ${stats.repeatedSentenceRatio}
- template phrase hits: ${stats.templateHits}

Heuristic signals:
${signals.map((signal) => `- ${signal.quote}`).join('\n') || 'None'}

Focus: ${focus}.

Return JSON only:
{"summary":"150-250 word summary of the manuscript","signals":[{"quote":"exact sentence from the manuscript","reason":"why it looks repetitive or template-like","confidence":"low|medium|high"}],"verdict":"low|medium|high","disclaimer":"short caveat"}`;

      const result = await router.chat(
        [
          {
            role: 'system',
            content:
              'You are a read-only editorial pre-check assistant. Base every signal on the supplied text. Never claim that AI authorship is proven. Keep the summary factual and concise. Return a valid JSON object only.',
          },
          { role: 'user', content: prompt },
        ],
        { maxTokens: 900, temperature: 0.1, json: true },
      );

      if (result) {
        const parsed = parseJsonObject(result.text);
        const generatedSummary =
          parsed && typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim()
            : null;
        const generatedSignals = parsed ? normalizeAiSignals(parsed.signals) : [];
        const generatedVerdict = parsed ? normalizeVerdict(parsed.verdict) : null;

        if (generatedSummary) {
          const coverage =
            chunks.length < stats.chunkCount
              ? zh
                ? `（基于前 ${chunks.length}/${stats.chunkCount} 个片段）\n\n`
                : `(Based on the first ${chunks.length}/${stats.chunkCount} chunks.)\n\n`
              : '';

          return {
            mode: 'generated',
            model: result.model,
            summary: `${coverage}${generatedSummary}`,
            signals: [...generatedSignals, ...signals]
              .filter(
                (signal, index, all) =>
                  all.findIndex((item) => normalizeSentence(item.quote) === normalizeSentence(signal.quote)) === index,
              )
              .slice(0, 8),
            verdict: generatedVerdict ?? verdict,
            stats,
            disclaimer,
          };
        }
      }
    }
  } catch (error) {
    console.error('precheck generation failed', error);
  }

  // Some Workers AI models reject the structured JSON call or return malformed
  // JSON. Fall back to one plain-text summary call before dropping to heuristics.
  try {
    const simple = await router.chat(
      [
        {
          role: 'system',
          content: zh
            ? '你是学术期刊的只读预审助手。请用中文写一段 150-250 字的全文摘要，覆盖主要贡献、方法、结论和可能的写作问题。不要声称已证明稿件由 AI 写作，也不要给出录用结论。'
            : 'You are a read-only editorial pre-check assistant. Write a 150-250 word summary covering the main contribution, methods, conclusions and possible writing issues. Do not claim AI authorship is proven and do not make an acceptance decision.',
        },
        { role: 'user', content: text.slice(0, 12_000) },
      ],
      { maxTokens: 700, temperature: 0.2 },
    );

    if (simple) {
      return {
        mode: 'generated',
        model: simple.model,
        summary: simple.text,
        signals,
        verdict,
        stats,
        disclaimer,
      };
    }
  } catch (error) {
    console.error('precheck plain summary failed', error);
  }

  return {
    mode: 'heuristic',
    model: null,
    summary: fallbackSummary,
    signals,
    verdict,
    stats,
    disclaimer,
  };
}

export function toPrecheckResponse(
  analysis: PrecheckAnalysis,
  focus: 'summary' | 'style' | 'both',
  runId?: string,
): PrecheckResponse {
  return {
    runId,
    mode: analysis.mode,
    model: analysis.model,
    focus,
    summary: analysis.summary,
    signals: analysis.signals,
    verdict: analysis.verdict,
    stats: analysis.stats,
    disclaimer: analysis.disclaimer,
  };
}
