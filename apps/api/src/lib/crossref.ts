import type {
  CrossrefRecord,
  ReferenceCheckItem,
  ReferenceCheckReport,
  ReferenceCheckStatus,
} from '@vertex/shared';
import type { Env } from '../types';

const CROSSREF_BASE = 'https://api.crossref.org';
const REQUEST_TIMEOUT_MS = 25_000;
const MAX_SECTION_CHARS = 80_000;
const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 20;
const SEARCH_QUOTA = 3;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 200;

const doiCache = new Map<string, { record: CrossrefRecord; at: number }>();

function readCache(doi: string): CrossrefRecord | null {
  const entry = doiCache.get(doi);
  if (!entry) return null;
  if (Date.now() - entry.at > CACHE_TTL_MS) {
    doiCache.delete(doi);
    return null;
  }
  return entry.record;
}

function writeCache(doi: string, record: CrossrefRecord): void {
  if (doiCache.size >= CACHE_MAX_ENTRIES) {
    const oldest = doiCache.keys().next().value;
    if (oldest) doiCache.delete(oldest);
  }
  doiCache.set(doi, { record, at: Date.now() });
}

interface CrossrefAuthor {
  given?: string;
  family?: string;
  name?: string;
}

interface CrossrefMessage {
  DOI?: string;
  title?: string[];
  'container-title'?: string[];
  publisher?: string;
  type?: string;
  issued?: { 'date-parts'?: number[][] };
  author?: CrossrefAuthor[];
  'updated-by'?: Array<{ type?: string; DOI?: string }>;
}

interface CrossrefResponse {
  status?: string;
  message?: CrossrefMessage;
}

function referenceUrl(doi: string): string {
  return `https://doi.org/${doi}`;
}

function mailto(env: Env): string {
  return env.CROSSREF_MAILTO?.trim() || 'contact@future-vertex.com';
}

interface FetchOutcome {
  data: unknown | null;
  failure: 'timeout' | 'http' | 'network' | null;
}

async function crossrefRequest(
  env: Env,
  path: string,
  params: Record<string, string | number> = {},
): Promise<FetchOutcome> {
  const url = new URL(`${CROSSREF_BASE}${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }
  url.searchParams.set('mailto', mailto(env));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url.toString(), {
      headers: {
        accept: 'application/json',
        'user-agent': `FutureVertexCrossref/0.1 (mailto:${mailto(env)})`,
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      return { data: null, failure: response.status === 404 ? null : 'http' };
    }
    return { data: (await response.json()) as unknown, failure: null };
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    return { data: null, failure: aborted ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

function mapAuthors(authors: CrossrefAuthor[] | undefined): string[] {
  if (!authors?.length) return [];
  return authors
    .slice(0, 6)
    .map((author) => {
      if (author.name) return author.name;
      return [author.given, author.family].filter(Boolean).join(' ').trim();
    })
    .filter(Boolean);
}

function isRetracted(updatedBy: CrossrefMessage['updated-by']): boolean {
  if (!updatedBy?.length) return false;
  return updatedBy.some((entry) => /retract|withdraw/i.test(entry.type ?? ''));
}

function mapRecord(message: CrossrefMessage): CrossrefRecord | null {
  const doi = normalizeDoi(message.DOI ?? '');
  if (!doi) return null;
  const title = message.title?.[0]?.replace(/\s+/g, ' ').trim() || null;
  const issued = message.issued?.['date-parts']?.[0]?.[0];

  return {
    doi,
    url: referenceUrl(doi),
    title,
    containerTitle: message['container-title']?.[0]?.trim() || null,
    publisher: message.publisher?.trim() || null,
    type: message.type?.trim() || null,
    year: typeof issued === 'number' ? issued : null,
    authors: mapAuthors(message.author),
    retracted: isRetracted(message['updated-by']),
  };
}

/** Normalise a DOI found in a PDF reference list. */
export function normalizeDoi(raw: string): string | null {
  const match = raw.match(/10\.\d{4,9}\/[-._;()/:a-zA-Z0-9]+/);
  if (!match) return null;
  return match[0].replace(/[.,;:)\]}]+$/, '').toLowerCase();
}

export interface DoiLookupResult {
  status: 'ok' | 'not_found' | 'unavailable';
  record: CrossrefRecord | null;
}

export async function lookupDoiDetailed(env: Env, rawDoi: string): Promise<DoiLookupResult> {
  const doi = normalizeDoi(rawDoi);
  if (!doi) return { status: 'not_found', record: null };

  const cached = readCache(doi);
  if (cached) return { status: 'ok', record: cached };

  const outcome = await crossrefRequest(env, `/works/${encodeURIComponent(doi)}`);
  if (outcome.failure) return { status: 'unavailable', record: null };

  const payload = outcome.data as CrossrefResponse | null;
  if (!payload?.message) return { status: 'not_found', record: null };

  const record = mapRecord(payload.message);
  if (!record) return { status: 'not_found', record: null };

  writeCache(doi, record);
  return { status: 'ok', record };
}

export async function lookupDoi(env: Env, rawDoi: string): Promise<CrossrefRecord | null> {
  const result = await lookupDoiDetailed(env, rawDoi);
  return result.record;
}

export interface ReferenceSearchResult {
  status: 'ok' | 'not_found' | 'unavailable';
  record: CrossrefRecord | null;
  coverage: number;
}

export async function searchReference(
  env: Env,
  query: string,
): Promise<ReferenceSearchResult> {
  const cleaned = dehyphenate(query).replace(/\s+/g, ' ').trim().slice(0, 240);
  if (cleaned.length < 20) return { status: 'not_found', record: null, coverage: 0 };

  const outcome = await crossrefRequest(env, '/works', {
    'query.bibliographic': cleaned,
    rows: 1,
  });
  if (outcome.failure) return { status: 'unavailable', record: null, coverage: 0 };

  const payload = outcome.data as { message?: { items?: CrossrefMessage[] } } | null;
  const item = payload?.message?.items?.[0];
  if (!item) return { status: 'not_found', record: null, coverage: 0 };

  const record = mapRecord(item);
  if (!record) return { status: 'not_found', record: null, coverage: 0 };

  return { status: 'ok', record, coverage: titleCoverage(record.title, cleaned) };
}

/** How much of the Crossref title is present in the raw reference string. */
export function titleCoverage(title: string | null, raw: string): number {
  if (!title) return 0;
  const titleTokens = tokenize(title);
  if (titleTokens.length < 3) return 0;
  const rawTokens = new Set(tokenize(dehyphenate(raw)));
  const hits = titleTokens.filter((token) => rawTokens.has(token)).length;
  return hits / titleTokens.length;
}

/** Join words split by a PDF line-break hyphen ("entan- gling" → "entangling"). */
function dehyphenate(value: string): string {
  return value.replace(/([a-z])-\s+([a-z])/g, '$1$2');
}

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
    .split(' ')
    .filter((token) => token.length > 2);
}

function findReferenceSection(text: string): string | null {
  const pattern =
    /(?:^|\n)\s*(?:\d+\.?\s*)?(references|reference list|bibliography|works cited|literature cited|参考文献|參考文獻)\s*:?\s*(?=\n|$)/gi;
  let lastIndex = -1;
  for (const match of text.matchAll(pattern)) {
    if (match.index !== undefined) lastIndex = match.index + match[0].length;
  }
  if (lastIndex >= 0) {
    const section = text.slice(lastIndex).trim();
    if (section.length >= 40) return section.slice(0, MAX_SECTION_CHARS);
  }

  return findNumberedReferenceRun(text);
}

/**
 * Some PDFs (notably arXiv) drop the "References" heading but keep the
 * numbered list. Detect the last ascending [1], [2], ... run in the tail.
 */
function findNumberedReferenceRun(text: string): string | null {
  const starts = [...text.matchAll(/(?:^|\n)\s*\[(\d{1,3})\]\s+/g)].map((match) => ({
    index: match.index ?? 0,
    number: Number(match[1]),
  }));
  if (starts.length < 5) return null;

  for (let cursor = starts.length - 1; cursor >= 0; cursor -= 1) {
    if (starts[cursor].number !== 1) continue;
    const run = starts.slice(cursor);
    if (run.length < 5 || starts[cursor].index < text.length * 0.4) continue;

    let ascending = 0;
    for (let index = 1; index < Math.min(run.length, 12); index += 1) {
      if (run[index].number === run[index - 1].number + 1) ascending += 1;
    }
    if (ascending >= 4) return text.slice(starts[cursor].index);
  }

  return null;
}

function isNumberedStart(line: string): boolean {
  return /^(?:\[\d{1,3}\]|\d{1,3}[.)]|\d{1,3}\s)/.test(line);
}

function isAuthorStart(line: string): boolean {
  return /^[A-Z][A-Za-zÀ-ÖØ-öø-ÿ'’\-]+,\s+(?:[A-Z]\.|[A-Z][a-z]+|[A-Z]{2,})/.test(line);
}

/**
 * Split the reference section into entries. Numbered entries are preferred,
 * then author-year lines (APA/Harvard style), then blank-line groups and
 * single long lines.
 */
export function splitReferenceEntries(section: string): string[] {
  const cleaned = section.replace(/\[\[PAGE:\d+\]\]/g, '\n');
  const lines = cleaned
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^\d{1,3}\s+(?=[A-Z][A-Za-zÀ-ÖØ-öø-ÿ'’\-]+,\s+[A-Z])/, ''),
    )
    .filter((line) => line.length > 0 && !/^\[PAGE:\d+\]$/.test(line));

  if (lines.length === 0) return [];

  const numbered = lines.filter(isNumberedStart).length;
  if (numbered >= 3) {
    const entries: string[] = [];
    let current = '';
    for (const line of lines) {
      if (isNumberedStart(line)) {
        if (current) entries.push(current);
        current = line;
      } else if (current) {
        current = `${current} ${line}`;
      }
    }
    if (current) entries.push(current);
    return entries;
  }

  if (lines.filter(isAuthorStart).length >= 3) {
    const entries: string[] = [];
    let current = '';
    for (const line of lines) {
      if (isAuthorStart(line) && current.length > 40) {
        entries.push(current);
        current = line;
      } else {
        current = current ? `${current} ${line}` : line;
      }
    }
    if (current) entries.push(current);
    return entries;
  }

  const paragraphGroups = cleaned
    .split(/\n\s*\n/)
    .map((group) => group.replace(/\s+/g, ' ').trim())
    .filter((group) => group.length >= 30);
  if (paragraphGroups.length >= 3) return paragraphGroups;

  return lines.filter((line) => line.length >= 30).map((line) => line.replace(/\s+/g, ' '));
}

function pickStatus(
  record: CrossrefRecord,
  raw: string,
): { status: ReferenceCheckStatus; note: string | null } {
  if (record.retracted) {
    return { status: 'retracted', note: 'Crossref reports a retraction or withdrawal update.' };
  }
  // Only compare titles when the reference carries enough words to compare;
  // DOI-only fallbacks must not be flagged as mismatches.
  if (record.title && tokenize(raw).length >= 8) {
    const coverage = titleCoverage(record.title, raw);
    if (coverage < 0.3) {
      return {
        status: 'doi_mismatch',
        note: 'The DOI resolves to a record whose title does not match this reference.',
      };
    }
  }
  return { status: 'verified', note: null };
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await mapper(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * Verify the manuscript reference list against Crossref. References with a DOI
 * are resolved directly; a few DOI-less entries are matched bibliographically.
 */
export async function verifyReferences(
  env: Env,
  text: string,
  options: { limit?: number } = {},
): Promise<ReferenceCheckReport> {
  const limit = Math.min(MAX_LIMIT, Math.max(1, options.limit ?? DEFAULT_LIMIT));
  const section = findReferenceSection(text);
  const entries = section ? splitReferenceEntries(section).slice(0, limit * 2) : [];

  const fallbackDois = section
    ? []
    : [...new Set([...text.matchAll(/10\.\d{4,9}\/[-._;()/:a-zA-Z0-9]+/g)].map((match) => match[0]))];

  const candidates: Array<{ raw: string; doi: string | null }> =
    entries.length > 0
      ? entries.map((raw) => ({ raw: raw.slice(0, 600), doi: normalizeDoi(raw) }))
      : fallbackDois.slice(0, limit).map((doi) => ({ raw: doi, doi: normalizeDoi(doi) }));

  const seen = new Set<string>();
  const unique = candidates.filter((candidate) => {
    const key = candidate.doi ?? candidate.raw.slice(0, 160).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const selected = unique.slice(0, limit);
  let searchBudget = SEARCH_QUOTA;
  let skipped = Math.max(0, unique.length - selected.length);

  const items: ReferenceCheckItem[] = await mapLimit(selected, 5, async (candidate, index) => {
    if (candidate.doi) {
      const result = await lookupDoiDetailed(env, candidate.doi);
      if (result.status === 'unavailable') {
        return {
          index: index + 1,
          raw: candidate.raw,
          doi: candidate.doi,
          status: 'unavailable' as const,
          note: 'Crossref did not respond in time. Run the check again.',
          crossref: null,
        };
      }
      if (!result.record) {
        return {
          index: index + 1,
          raw: candidate.raw,
          doi: candidate.doi,
          status: 'not_found' as const,
          note: 'DOI is not registered in Crossref.',
          crossref: null,
        };
      }
      const record = result.record;
      const { status, note } = pickStatus(record, candidate.raw);
      return {
        index: index + 1,
        raw: candidate.raw,
        doi: candidate.doi,
        status,
        note,
        crossref: record,
      };
    }

    if (searchBudget > 0) {
      searchBudget -= 1;
      const found = await searchReference(env, candidate.raw);
      if (found.status === 'unavailable') {
        return {
          index: index + 1,
          raw: candidate.raw,
          doi: null,
          status: 'unavailable' as const,
          note: 'Crossref did not respond in time. Run the check again.',
          crossref: null,
        };
      }
      // only accept strong title matches
      if (found.status === 'ok' && found.record && found.coverage >= 0.5) {
        return {
          index: index + 1,
          raw: candidate.raw,
          doi: null,
          status: found.record.retracted ? ('retracted' as const) : ('matched' as const),
          note: found.record.retracted
            ? 'Crossref reports a retraction or withdrawal update.'
            : 'Matched by title through a Crossref bibliographic search; the reference itself has no DOI.',
          crossref: found.record,
        };
      }
    } else {
      return {
        index: index + 1,
        raw: candidate.raw,
        doi: null,
        status: 'unchecked' as const,
        note: 'Not checked: the bibliographic-search budget for this run was reached.',
        crossref: null,
      };
    }

    return {
      index: index + 1,
      raw: candidate.raw,
      doi: null,
      status: 'not_found' as const,
      note: 'No matching Crossref record was found for this reference.',
      crossref: null,
    };
  });

  const summary = {
    verified: items.filter((item) => item.status === 'verified').length,
    matched: items.filter((item) => item.status === 'matched').length,
    retracted: items.filter((item) => item.status === 'retracted').length,
    doiMismatch: items.filter((item) => item.status === 'doi_mismatch').length,
    notFound: items.filter((item) => item.status === 'not_found').length,
    unavailable: items.filter((item) => item.status === 'unavailable').length,
    unchecked: items.filter((item) => item.status === 'unchecked').length + skipped,
  };

  return {
    checkedAt: new Date().toISOString(),
    limit,
    source: entries.length > 0 ? 'reference_section' : 'doi_scan',
    total: items.length + skipped,
    summary,
    items,
  };
}
