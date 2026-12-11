export interface ChunkDraft {
  content: string;
  section: string | null;
  pageStart: number | null;
  pageEnd: number | null;
  chunkIndex: number;
}

const PAGE_MARKER = /\[\[PAGE:(\d+)\]\]/;

function isHeading(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 120) return false;
  if (/^#{1,6}\s+/.test(trimmed)) return true;
  if (/^(第[一二三四五六七八九十百]+[章节篇]|[一二三四五六七八九十]+、)/.test(trimmed)) return true;
  if (/^\d+(\.\d+){0,3}[\s、.．]/.test(trimmed)) return true;
  return false;
}

function cleanHeading(line: string): string {
  return line.replace(/^#{1,6}\s+/, '').trim();
}

/**
 * Structure-aware chunking for text/markdown/PDF-extracted text.
 * PDF ingestion marks page boundaries with [[PAGE:n]].
 */
export function chunkText(
  text: string,
  options: { targetChars?: number; overlapChars?: number } = {},
): ChunkDraft[] {
  const target = options.targetChars ?? 1400;
  const overlap = options.overlapChars ?? 180;
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: Array<{ text: string; page: number | null; heading: string | null }> = [];

  let page: number | null = null;
  let heading: string | null = null;
  let buffer: string[] = [];

  const flush = () => {
    const content = buffer.join('\n').trim();
    if (content) blocks.push({ text: content, page, heading });
    buffer = [];
  };

  for (const rawLine of lines) {
    const marker = rawLine.match(PAGE_MARKER);
    if (marker) {
      flush();
      page = Number(marker[1]);
      continue;
    }

    if (isHeading(rawLine)) {
      flush();
      heading = cleanHeading(rawLine);
      buffer.push(rawLine.trim());
      continue;
    }

    if (!rawLine.trim()) {
      flush();
      continue;
    }

    buffer.push(rawLine);
  }
  flush();

  const chunks: ChunkDraft[] = [];
  let current: typeof blocks = [];
  let currentLength = 0;

  const pushChunk = () => {
    if (current.length === 0) return;

    const content = current.map((block) => block.text).join('\n\n').trim();
    if (!content) return;

    const pages = current
      .map((block) => block.page)
      .filter((value): value is number => value !== null);
    const section = [...current].reverse().find((block) => block.heading)?.heading ?? null;

    chunks.push({
      content,
      section,
      pageStart: pages.length ? Math.min(...pages) : null,
      pageEnd: pages.length ? Math.max(...pages) : null,
      chunkIndex: chunks.length,
    });

    const keep: typeof blocks = [];
    let keepLength = 0;
    for (let index = current.length - 1; index >= 0; index -= 1) {
      const block = current[index];
      if (keepLength + block.text.length > overlap && keep.length > 0) break;
      keep.unshift(block);
      keepLength += block.text.length;
    }
    current = keep;
    currentLength = keepLength;
  };

  for (const block of blocks) {
    if (currentLength + block.text.length > target && current.length > 0) {
      pushChunk();
    }
    current.push(block);
    currentLength += block.text.length;
  }
  pushChunk();

  return chunks;
}
