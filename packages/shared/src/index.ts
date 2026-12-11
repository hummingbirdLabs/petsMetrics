export type Role = 'platform_admin' | 'owner' | 'editor' | 'author' | 'reviewer';

export type ManuscriptStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'reviews_complete'
  | 'revision_requested'
  | 'accepted'
  | 'rejected'
  | 'published';

export const MANUSCRIPT_STATUSES: ManuscriptStatus[] = [
  'submitted',
  'under_review',
  'reviews_complete',
  'revision_requested',
  'accepted',
  'published',
  'rejected',
];

export type ArticleType = 'research' | 'review' | 'letter' | 'data';

export type ReviewStatus = 'invited' | 'accepted' | 'declined' | 'completed';

export type Recommendation = 'accept' | 'minor_revision' | 'major_revision' | 'reject';

export interface TenantSummary {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  accent: string;
}

export interface JournalSummary {
  id: string;
  tenantId: string;
  slug: string;
  name: string;
  field: string;
  issn: string | null;
  frequency: string | null;
  openAccess: boolean;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  title: string | null;
  affiliation: string | null;
  platformAdmin: boolean;
  locale: string;
}

export interface Bootstrap {
  user: SessionUser;
  tenants: TenantSummary[];
  activeTenant: TenantSummary | null;
  journals: JournalSummary[];
  role: Role;
}

export interface ManuscriptSummary {
  id: string;
  code: string;
  title: string;
  status: ManuscriptStatus;
  articleType: ArticleType;
  journalId: string;
  journalName: string;
  authorId: string;
  authorName: string;
  submittedAt: string | null;
  updatedAt: string;
  publishedAt: string | null;
  reviewCount: number;
  reviewsCompleted: number;
}

export interface ReviewItem {
  id: string;
  reviewerName: string | null;
  reviewerAffiliation: string | null;
  anonymous: boolean;
  status: ReviewStatus;
  recommendation: Recommendation | null;
  comments: string | null;
  confidentialNote: string | null;
  dueDate: string | null;
  invitedAt: string;
  completedAt: string | null;
}

export interface DecisionItem {
  id: string;
  decision: Recommendation;
  letter: string | null;
  editorName: string;
  createdAt: string;
}

export interface ActivityItem {
  id: string;
  type: string;
  message: string;
  createdAt: string;
  manuscriptId: string | null;
  manuscriptCode: string | null;
  actorName: string | null;
}

export interface ManuscriptDetail extends ManuscriptSummary {
  abstract: string;
  keywords: string[];
  coverLetter: string | null;
  doi: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  authorAffiliation: string | null;
  journalField: string;
}

export interface ManuscriptDetailResponse {
  manuscript: ManuscriptDetail;
  reviews: ReviewItem[];
  decisions: DecisionItem[];
  activities: ActivityItem[];
  hasFullText: boolean;
  file: {
    name: string;
    size: number;
    version: number;
    parseStatus: 'pending' | 'parsing' | 'ready' | 'failed';
    parseError: string | null;
  } | null;
  permissions: {
    viewerRole: string;
    canSeeReviewerNames: boolean;
    canDecide: boolean;
    canInviteReviewers: boolean;
    canPrecheck: boolean;
    canParse: boolean;
    myReviewId: string | null;
    myReviewStatus: ReviewStatus | null;
  };
}

export interface ReviewerOption {
  id: string;
  name: string;
  title: string | null;
  affiliation: string | null;
  active: number;
}

export interface ReviewerRecommendation {
  id: string;
  name: string;
  title: string | null;
  affiliation: string | null;
  score: number;
  reasons: string[];
  active: number;
}

export interface ReviewerRecommendationResponse {
  method: 'semantic' | 'lexical';
  recommendations: ReviewerRecommendation[];
  excluded: {
    id: string;
    name: string;
    reason: 'already_assigned' | 'conflict' | 'self';
  }[];
}

export interface PolicyCitation {
  id: string;
  title: string;
  section: string;
  journalId: string | null;
  journalName: string | null;
  content: string;
  score: number;
}

export interface PolicyAnswerResponse {
  mode: 'generated' | 'extractive';
  retrieval: 'semantic' | 'lexical';
  answer: string | null;
  citations: PolicyCitation[];
}

export interface AgentToolTrace {
  tool: string;
  summary: string;
}

export interface EditorialAgentResponse {
  mode: 'generated' | 'rule';
  intent: 'general' | 'decision';
  answer: string;
  recommendedAction: string | null;
  suggestedDecision: Recommendation | null;
  draftLetter: string | null;
  tools: AgentToolTrace[];
  citations: PolicyCitation[];
  runId?: string;
  model?: string | null;
}

export interface RagCitation {
  chunkId: string;
  documentId: string;
  title: string;
  journalId: string | null;
  section: string | null;
  pageStart: number | null;
  pageEnd: number | null;
  content: string;
  score: number;
}

export interface RagDocumentSummary {
  id: string;
  tenantId: string;
  journalId: string | null;
  title: string;
  sourceType: 'text' | 'markdown' | 'pdf' | 'url';
  sourceUri: string | null;
  version: string | null;
  status: 'processing' | 'ready' | 'failed';
  chunkCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface RagIngestResponse {
  id: string;
  status: 'processing' | 'ready';
  chunks: number;
  embedded: boolean;
}

export interface RagUploadResponse extends RagIngestResponse {
  title: string;
  fileName: string;
}

export interface RagSearchResponse {
  retrieval: 'hybrid' | 'lexical' | 'semantic';
  results: RagCitation[];
}

export interface RagAskResponse {
  mode: 'generated' | 'extractive';
  retrieval: 'hybrid' | 'lexical' | 'semantic';
  answer: string | null;
  citations: RagCitation[];
}

export interface AgentRunSummary {
  id: string;
  tenantId: string;
  manuscriptId: string | null;
  actorName: string | null;
  mode: string;
  intent: string | null;
  model: string | null;
  question: string;
  answer: string | null;
  suggestedDecision: Recommendation | null;
  latencyMs: number | null;
  createdAt: string;
  tools: AgentToolTrace[];
}

export type PrecheckVerdict = 'low' | 'medium' | 'high';

export interface PrecheckSignal {
  quote: string;
  reason: string;
  confidence: PrecheckVerdict;
}

export interface PrecheckStats {
  charCount: number;
  wordCount: number;
  sentenceCount: number;
  avgSentenceLength: number;
  repeatedSentenceRatio: number;
  templateHits: number;
  chunkCount: number;
}

export interface PrecheckResponse {
  runId?: string;
  mode: 'generated' | 'heuristic';
  model: string | null;
  focus: 'summary' | 'style' | 'both';
  summary: string;
  signals: PrecheckSignal[];
  verdict: PrecheckVerdict;
  stats: PrecheckStats;
  disclaimer: string;
}

export type AuthorAskSourceKind = 'manuscript' | 'policy' | 'review' | 'decision';

export interface AuthorAskSource {
  id: string;
  kind: AuthorAskSourceKind;
  title: string;
  section: string | null;
  page: number | null;
  excerpt: string;
  score: number;
}

export interface AuthorAskResponse {
  mode: 'generated' | 'extractive';
  retrieval: 'semantic' | 'lexical';
  answer: string | null;
  sources: AuthorAskSource[];
  model: string | null;
  disclaimer: string;
}

export interface ReviewEvidence {
  quote: string;
  section: string | null;
  page: number | null;
  note: string;
}

export interface ReviewTaskDeliverable {
  recommendation: Recommendation | null;
  confidence: 'low' | 'medium' | 'high';
  summary: string;
  strengths: string[];
  weaknesses: string[];
  questions: string[];
  comments: string;
  confidentialNote: string | null;
  evidence: ReviewEvidence[];
  citations: PolicyCitation[];
  disclaimer: string;
}

export interface ReviewTaskResponse extends ReviewTaskDeliverable {
  taskId?: string;
  mode: 'generated' | 'rule';
  provider: 'deepseek' | 'workers-ai' | 'rule';
  model: string | null;
  retrieval: 'semantic' | 'lexical';
  toolTrace: AgentToolTrace[];
}

export type AgentSessionStatus = 'active' | 'running' | 'failed';

export interface AgentToolCallRecord {
  tool: string;
  input: unknown;
  ok: boolean;
  output?: unknown;
  error?: string;
}

export interface AgentMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  toolCalls: AgentToolCallRecord[];
  model: string | null;
  provider: string | null;
  createdAt: string;
}

export interface AgentSessionSummary {
  id: string;
  tenantId: string;
  manuscriptId: string | null;
  manuscriptCode: string | null;
  manuscriptTitle: string | null;
  title: string;
  status: AgentSessionStatus;
  actorRole: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AgentSessionDetail extends AgentSessionSummary {
  messages: AgentMessage[];
}

export interface AgentSessionListResponse {
  sessions: AgentSessionSummary[];
}

export interface AgentTurnResponse {
  sessionId: string;
  messageId: string;
  content: string;
  toolCalls: AgentToolCallRecord[];
  model: string | null;
  provider: string | null;
  queued?: boolean;
}

export interface ReviewerLoad {
  id: string;
  name: string;
  affiliation: string | null;
  active: number;
}

export interface DashboardData {
  scope: 'editor' | 'author' | 'reviewer';
  counts: Partial<Record<ManuscriptStatus, number>>;
  total: number;
  inReview: number;
  accepted: number;
  avgTurnaroundDays: number | null;
  recent: ManuscriptSummary[];
  activity: ActivityItem[];
  reviewers: ReviewerLoad[];
}

export type ReferenceCheckStatus =
  | 'verified'
  | 'matched'
  | 'retracted'
  | 'doi_mismatch'
  | 'not_found'
  | 'unavailable'
  | 'unchecked';

export interface CrossrefRecord {
  doi: string;
  url: string;
  title: string | null;
  containerTitle: string | null;
  publisher: string | null;
  type: string | null;
  year: number | null;
  authors: string[];
  retracted: boolean;
}

export interface ReferenceCheckItem {
  index: number;
  raw: string;
  doi: string | null;
  status: ReferenceCheckStatus;
  note: string | null;
  crossref: CrossrefRecord | null;
}

export interface ReferenceCheckSummary {
  verified: number;
  matched: number;
  retracted: number;
  doiMismatch: number;
  notFound: number;
  unavailable: number;
  unchecked: number;
}

export interface ReferenceCheckReport {
  checkedAt: string;
  limit: number;
  source: 'reference_section' | 'doi_scan';
  total: number;
  summary: ReferenceCheckSummary;
  items: ReferenceCheckItem[];
}

