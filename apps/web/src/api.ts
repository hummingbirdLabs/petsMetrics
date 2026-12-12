import type {
  AgentSessionDetail,
  AgentSessionListResponse,
  AgentTurnResponse,
  AgentRunSummary,
  AuthorAskResponse,
  Bootstrap,
  DashboardData,
  EditorialAgentResponse,
  ManuscriptDetailResponse,
  ManuscriptSummary,
  PolicyAnswerResponse,
  PrecheckResponse,
  RagAskResponse,
  RagDocumentSummary,
  RagIngestResponse,
  RagSearchResponse,
  RagUploadResponse,
  ReferenceCheckReport,
  ReviewerOption,
  ReviewerRecommendationResponse,
  ReviewTaskResponse,
} from '@vertex/shared';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const API_BASE = (import.meta.env.VITE_API_BASE ?? '').replace(/\/+$/, '');

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(apiUrl(path), { credentials: 'include', ...init, headers });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
    const code = `${body.error ?? `HTTP ${res.status}`} (${res.status})`;
    throw new ApiError(body.detail ? `${code}: ${body.detail}` : code, res.status);
  }
  return (await res.json()) as T;
}

function query(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  return search.toString();
}

export const api = {
  me: () => request<Bootstrap>('/api/auth/me'),
  login: (email: string, password: string) =>
    request<Bootstrap>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  logout: () => request<{ ok: true }>('/api/auth/logout', { method: 'POST' }),
  switchTenant: (tenantId: string) =>
    request<Bootstrap>('/api/auth/switch-tenant', {
      method: 'POST',
      body: JSON.stringify({ tenantId }),
    }),
  dashboard: (params: { tenantId: string; journalId?: string }) =>
    request<DashboardData>(`/api/dashboard?${query(params)}`),
  manuscripts: (params: {
    tenantId: string;
    journalId?: string;
    status?: string;
    q?: string;
  }) => request<{ manuscripts: ManuscriptSummary[] }>(`/api/manuscripts?${query(params)}`),
  manuscript: (id: string) => request<ManuscriptDetailResponse>(`/api/manuscripts/${id}`),
  verifyReferences: (manuscriptId: string, limit?: number) =>
    request<{ report: ReferenceCheckReport }>(
      `/api/manuscripts/${manuscriptId}/references/verify`,
      { method: 'POST', body: JSON.stringify({ limit }) },
    ),
  createManuscript: (payload: FormData) =>
    request<{ id: string; code: string }>('/api/manuscripts', {
      method: 'POST',
      body: payload,
    }),
  reviewers: (params: { tenantId: string; manuscriptId?: string }) =>
    request<{ reviewers: ReviewerOption[] }>(`/api/reviewers?${query(params)}`),
  recommendations: (manuscriptId: string) =>
    request<ReviewerRecommendationResponse>(
      `/api/manuscripts/${manuscriptId}/recommendations`,
    ),
  askPolicy: (payload: { tenantId: string; journalId?: string; question: string }) =>
    request<PolicyAnswerResponse>('/api/policies/ask', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  askEditorAgent: (manuscriptId: string, question: string) =>
    request<EditorialAgentResponse>(`/api/manuscripts/${manuscriptId}/agent`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),
  inviteReviewer: (manuscriptId: string, payload: { reviewerId: string; dueDate?: string }) =>
    request<{ ok: true }>(`/api/manuscripts/${manuscriptId}/reviews`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  respondToReview: (
    reviewId: string,
    payload: {
      action: 'accept' | 'decline' | 'submit';
      recommendation?: string;
      comments?: string;
      confidentialNote?: string;
    },
  ) =>
    request<{ ok: true }>(`/api/reviews/${reviewId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  submitDecision: (manuscriptId: string, payload: { decision: string; letter?: string }) =>
    request<{ ok: true }>(`/api/manuscripts/${manuscriptId}/decisions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  ragDocuments: (params: { tenantId: string; journalId?: string }) =>
    request<{ documents: RagDocumentSummary[] }>(`/api/rag/documents?${query(params)}`),
  createRagDocument: (payload: {
    tenantId: string;
    journalId?: string | null;
    title?: string;
    text?: string;
    sourceType?: string;
    sourceUri?: string | null;
    version?: string | null;
  }) =>
    request<RagIngestResponse>('/api/rag/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  uploadRagDocument: (payload: {
    tenantId: string;
    journalId?: string | null;
    title?: string;
    file: File;
  }) => {
    const form = new FormData();
    form.append('tenantId', payload.tenantId);
    if (payload.journalId) form.append('journalId', payload.journalId);
    if (payload.title) form.append('title', payload.title);
    form.append('file', payload.file, payload.file.name);
    return request<RagUploadResponse>('/api/rag/documents/upload', {
      method: 'POST',
      body: form,
    });
  },
  appendRagText: (
    documentId: string,
    payload: { tenantId: string; text: string },
  ) =>
    request<{ inserted: number; embedded: boolean; model: string | null }>(
      `/api/rag/documents/${documentId}/chunks`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  finalizeRagDocument: (documentId: string, tenantId: string) =>
    request<{ ok: true }>(`/api/rag/documents/${documentId}/finalize`, {
      method: 'POST',
      body: JSON.stringify({ tenantId }),
    }),
  deleteRagDocument: (documentId: string, tenantId: string) =>
    request<{ ok: true }>(`/api/rag/documents/${documentId}?${query({ tenantId })}`, {
      method: 'DELETE',
    }),
  ragSearch: (payload: {
    tenantId: string;
    journalId?: string | null;
    query: string;
    topK?: number;
  }) =>
    request<RagSearchResponse>('/api/rag/search', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  ragAsk: (payload: {
    tenantId: string;
    journalId?: string | null;
    question: string;
    topK?: number;
  }) =>
    request<RagAskResponse>('/api/rag/ask', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  agentRuns: (params: { tenantId: string; manuscriptId?: string }) =>
    request<{ runs: AgentRunSummary[] }>(`/api/agent/runs?${query(params)}`),
  precheckManuscript: (
    manuscriptId: string,
    payload: { focus?: 'summary' | 'style' | 'both' } = {},
  ) =>
    request<PrecheckResponse>(`/api/manuscripts/${manuscriptId}/precheck`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  runReviewTask: (manuscriptId: string, payload: { instructions?: string } = {}) =>
    request<ReviewTaskResponse>(`/api/manuscripts/${manuscriptId}/review-task`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  agentSessions: (params: { tenantId: string; manuscriptId?: string }) =>
    request<AgentSessionListResponse>(`/api/agent/sessions?${query(params)}`),
  createAgentSession: (payload: {
    tenantId: string;
    manuscriptId?: string | null;
    title?: string;
  }) =>
    request<{ session: AgentSessionDetail }>('/api/agent/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  agentSession: (sessionId: string) =>
    request<{ session: AgentSessionDetail }>(`/api/agent/sessions/${sessionId}`),
  bindAgentSessionManuscript: (sessionId: string, manuscriptId: string | null) =>
    request<{ session: AgentSessionDetail }>(`/api/agent/sessions/${sessionId}`, {
      method: 'PATCH',
      body: JSON.stringify({ manuscriptId }),
    }),
  agentMessage: (sessionId: string, content: string, background = false) =>
    request<AgentTurnResponse>(`/api/agent/sessions/${sessionId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, background }),
    }),
  agentMessageStream: async (sessionId: string, content: string) => {
    const res = await fetch(apiUrl(`/api/agent/sessions/${sessionId}/messages/stream`), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new ApiError(body.error ?? `HTTP ${res.status}`, res.status);
    }
    return res;
  },
  askManuscript: (
    manuscriptId: string,
    question: string,
    history: Array<{ question: string; answer: string }> = [],
  ) =>
    request<AuthorAskResponse>(`/api/manuscripts/${manuscriptId}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question, history }),
    }),
  parseManuscript: (manuscriptId: string) =>
    request<{ status: string; totalPages?: number; chars?: number }>(
      `/api/manuscripts/${manuscriptId}/parse`,
      { method: 'POST' },
    ),
};
