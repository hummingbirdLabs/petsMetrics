const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 'our', 'we',
  'using', 'based', 'study', 'paper', 'results', 'show', 'shows', 'approach', 'method',
  'methods', 'data', 'into', 'than', 'then', 'their', 'these', 'those', 'have', 'has',
  'been', 'can', 'not', 'but', 'its', 'also', 'such', 'which', 'when', 'where', 'who',
  'will', 'more', 'most', 'other', 'over', 'under', 'between', 'within', 'through', 'via',
  'use', 'used', 'new', 'two', 'one', 'all', 'any', 'may', 'might', 'should', 'could',
  'would', 'about', 'after', 'before', 'during', 'across', 'both', 'each', 'here', 'there',
  'however', 'therefore', 'thus', 'while', 'including', 'present', 'presents', 'propose',
  'proposed', 'provide', 'provides', 'allow', 'allows', 'enable', 'enables',
]);

function stem(token: string): string {
  return token.endsWith('s') && token.length > 4 ? token.slice(0, -1) : token;
}

export function tokenize(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token))
    .map(stem);
  return new Set(tokens);
}

export function lexicalMatch(
  queryTokens: Set<string>,
  profileText: string,
): { matched: string[]; score: number } {
  const profileTokens = tokenize(profileText);
  const matched = [...profileTokens].filter((token) => queryTokens.has(token));
  const profileCoverage = matched.length / Math.max(profileTokens.size, 1);
  const queryCoverage = matched.length / Math.max(queryTokens.size, 1);
  return {
    matched: matched.slice(0, 6),
    score: Math.min(1, profileCoverage * 0.65 + queryCoverage * 0.35),
  };
}

// Policy retrieval gives the title and section extra weight, so a heading
// match beats an incidental mention in body text when AI is not configured.
export function lexicalMatchWithHeading(
  queryTokens: Set<string>,
  headingText: string,
  bodyText: string,
): { matched: string[]; score: number } {
  const heading = lexicalMatch(queryTokens, headingText);
  const body = lexicalMatch(queryTokens, bodyText);
  const matched = [...new Set([...heading.matched, ...body.matched])];
  const headingBoost = heading.matched.length > 0 ? 0.08 : 0;
  return {
    matched,
    score: Math.min(1, heading.score * 0.5 + body.score * 0.5 + headingBoost),
  };
}

export function cosine(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(normA) * Math.sqrt(normB))));
}

// Small bilingual term map used only by the keyword fallback. When Workers AI
// is configured, retrieval uses multilingual embeddings and this is bypassed.
const POLICY_TERMS: Array<[string, string[]]> = [
  ['格式', ['format', 'formatting']],
  ['投稿', ['submission', 'submit']],
  ['同行评审', ['peer', 'review']],
  ['评审', ['review', 'peer']],
  ['审稿人', ['reviewer']],
  ['审稿', ['review', 'reviewer']],
  ['保密', ['confidential']],
  ['利益冲突', ['conflict', 'competing', 'interests']],
  ['数据可用性', ['data', 'availability']],
  ['数据', ['data']],
  ['代码', ['code']],
  ['可用性', ['availability']],
  ['声明', ['statement']],
  ['开放获取', ['open', 'access']],
  ['费用', ['charge', 'fee']],
  ['生成式', ['generative']],
  ['人工智能', ['generative', 'artificial', 'intelligence']],
  ['AI', ['generative', 'artificial', 'intelligence']],
  ['伦理', ['ethics', 'integrity']],
  ['作者', ['author', 'authors']],
  ['图片', ['figure', 'image']],
  ['引用', ['reference', 'citation']],
  ['参考文献', ['reference']],
  ['期刊', ['journal']],
  ['范围', ['scope']],
  ['摘要', ['abstract']],
  ['关键词', ['keyword']],
  ['字数', ['word']],
  ['要求', ['requirement']],
  ['政策', ['policy']],
  ['编辑部', ['editorial', 'office']],
  ['决定', ['decision']],
  ['版权', ['copyright']],
  ['许可', ['license']],
];

export function expandPolicyQuery(text: string): Set<string> {
  const tokens = tokenize(text);
  for (const [term, expansions] of POLICY_TERMS) {
    if (!text.includes(term)) continue;
    for (const expansion of expansions) tokens.add(stem(expansion));
  }
  return tokens;
}
