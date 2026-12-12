import type {
  AgentMessage,
  AgentSessionDetail,
  AgentSessionStatus,
  AgentSessionSummary,
  AgentToolCallRecord,
  Role,
} from '@vertex/shared';
import type { SessionUser } from '../../types';
import type { Env } from '../../types';
import { isEditorRole, roleInTenant } from '../session';

interface SessionRow {
  id: string;
  tenant_id: string;
  user_id: string;
  actor_role: string;
  manuscript_id: string | null;
  title: string;
  status: AgentSessionStatus;
  created_at: string;
  updated_at: string;
  manuscript_code: string | null;
  manuscript_title: string | null;
  message_count: number;
}

interface MessageRow {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  tool_calls_json: string | null;
  tool_results_json: string | null;
  model: string | null;
  provider: string | null;
  created_at: string;
}

function parseToolCalls(
  callsJson: string | null,
  resultsJson: string | null,
): AgentToolCallRecord[] {
  let calls: Array<{ tool?: unknown; input?: unknown }> = [];
  let results: Array<{ tool?: unknown; ok?: unknown; output?: unknown; error?: unknown }> = [];

  try {
    const parsed = JSON.parse(callsJson ?? '[]') as unknown;
    if (Array.isArray(parsed)) calls = parsed as typeof calls;
  } catch {
    calls = [];
  }

  try {
    const parsed = JSON.parse(resultsJson ?? '[]') as unknown;
    if (Array.isArray(parsed)) results = parsed as typeof results;
  } catch {
    results = [];
  }

  return calls.map((call, index) => {
    const result = results[index];
    return {
      tool: typeof call.tool === 'string' ? call.tool : 'unknown',
      input: call.input ?? {},
      ok: result ? result.ok === true : false,
      output: result?.output,
      error: typeof result?.error === 'string' ? result.error : undefined,
    };
  });
}

function mapSession(row: SessionRow): AgentSessionSummary {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    manuscriptId: row.manuscript_id,
    manuscriptCode: row.manuscript_code,
    manuscriptTitle: row.manuscript_title,
    title: row.title,
    status: row.status,
    actorRole: row.actor_role,
    messageCount: row.message_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMessage(row: MessageRow): AgentMessage {
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    toolCalls: parseToolCalls(row.tool_calls_json, row.tool_results_json),
    model: row.model,
    provider: row.provider,
    createdAt: row.created_at,
  };
}

interface ManuscriptAccessRow {
  id: string;
  tenant_id: string;
  author_id: string;
  code: string;
  title: string;
}

export async function canUseManuscript(
  env: Env,
  user: SessionUser,
  role: Role | null,
  manuscriptId: string,
): Promise<ManuscriptAccessRow | null> {
  const manuscript = await env.DB.prepare(
    'SELECT id, tenant_id, author_id, code, title FROM manuscripts WHERE id = ?',
  )
    .bind(manuscriptId)
    .first<ManuscriptAccessRow>();
  if (!manuscript) return null;
  if (!roleInTenant(user, manuscript.tenant_id)) return null;

  if (isEditorRole(role)) return manuscript;
  if (manuscript.author_id === user.id) return manuscript;

  const assignment = await env.DB.prepare(
    'SELECT 1 AS ok FROM reviews WHERE manuscript_id = ? AND reviewer_id = ? LIMIT 1',
  )
    .bind(manuscript.id, user.id)
    .first<{ ok: number }>();

  return assignment ? manuscript : null;
}

export async function createAgentSession(
  env: Env,
  user: SessionUser,
  tenantId: string,
  manuscriptId: string | null,
  requestedTitle: string | null,
): Promise<AgentSessionDetail> {
  const role = roleInTenant(user, tenantId);
  if (!role) throw new Error('forbidden');

  let title = requestedTitle?.trim().slice(0, 120) || '';
  let manuscript: ManuscriptAccessRow | null = null;

  if (manuscriptId) {
    manuscript = await canUseManuscript(env, user, role, manuscriptId);
    if (!manuscript) throw new Error('forbidden');
    if (!title) title = `${manuscript.code} · ${manuscript.title}`;
  }

  if (!title) title = 'New agent session';

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO agent_sessions
       (id, tenant_id, user_id, actor_role, manuscript_id, title, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
  )
    .bind(id, tenantId, user.id, role, manuscript?.id ?? null, title, now, now)
    .run();

  return {
    id,
    tenantId,
    manuscriptId: manuscript?.id ?? null,
    manuscriptCode: manuscript?.code ?? null,
    manuscriptTitle: manuscript?.title ?? null,
    title,
    status: 'active',
    actorRole: role,
    messageCount: 0,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

/**
 * Bind (or unbind) a manuscript on an existing session. Used by the agent
 * workspace when a session was created without a manuscript, so the run can
 * read the manuscript instead of failing with no_accessible_manuscript.
 */
export async function bindSessionManuscript(
  env: Env,
  user: SessionUser,
  sessionId: string,
  manuscriptId: string | null,
): Promise<AgentSessionDetail | null> {
  const session = await env.DB.prepare(
    `SELECT s.id, s.tenant_id, s.title, s.manuscript_id,
            m.code AS manuscript_code, m.title AS manuscript_title
     FROM agent_sessions s
     LEFT JOIN manuscripts m ON m.id = s.manuscript_id
     WHERE s.id = ? AND s.user_id = ?`,
  )
    .bind(sessionId, user.id)
    .first<{
      id: string;
      tenant_id: string;
      title: string;
      manuscript_id: string | null;
      manuscript_code: string | null;
      manuscript_title: string | null;
    }>();
  if (!session) return null;

  const role = roleInTenant(user, session.tenant_id);
  if (!role) throw new Error('forbidden');

  let manuscript: ManuscriptAccessRow | null = null;
  if (manuscriptId) {
    manuscript = await canUseManuscript(env, user, role, manuscriptId);
    if (!manuscript) throw new Error('forbidden');
  }

  const autoTitle =
    !session.manuscript_code ||
    !session.manuscript_title ||
    session.title === 'New agent session' ||
    session.title === `${session.manuscript_code} · ${session.manuscript_title}`;
  const title =
    manuscript && autoTitle ? `${manuscript.code} · ${manuscript.title}` : session.title;

  await env.DB.prepare(
    'UPDATE agent_sessions SET manuscript_id = ?, title = ?, updated_at = ? WHERE id = ?',
  )
    .bind(manuscript?.id ?? null, title, new Date().toISOString(), session.id)
    .run();

  return getAgentSession(env, user, session.id);
}

export async function listAgentSessions(
  env: Env,
  user: SessionUser,
  tenantId: string,
  manuscriptId: string | null,
): Promise<AgentSessionSummary[]> {
  const rows = await env.DB.prepare(
    `SELECT s.id, s.tenant_id, s.user_id, s.actor_role, s.manuscript_id, s.title, s.status,
            s.created_at, s.updated_at, m.code AS manuscript_code, m.title AS manuscript_title,
            (SELECT COUNT(*) FROM agent_messages msg WHERE msg.session_id = s.id) AS message_count
     FROM agent_sessions s
     LEFT JOIN manuscripts m ON m.id = s.manuscript_id
     WHERE s.tenant_id = ? AND s.user_id = ?
       AND (? IS NULL OR s.manuscript_id = ?)
     ORDER BY s.updated_at DESC
     LIMIT 50`,
  )
    .bind(tenantId, user.id, manuscriptId, manuscriptId)
    .all<SessionRow>();

  return rows.results.map(mapSession);
}

export async function getAgentSession(
  env: Env,
  user: SessionUser,
  sessionId: string,
): Promise<AgentSessionDetail | null> {
  const row = await env.DB.prepare(
    `SELECT s.id, s.tenant_id, s.user_id, s.actor_role, s.manuscript_id, s.title, s.status,
            s.created_at, s.updated_at, m.code AS manuscript_code, m.title AS manuscript_title,
            (SELECT COUNT(*) FROM agent_messages msg WHERE msg.session_id = s.id) AS message_count
     FROM agent_sessions s
     LEFT JOIN manuscripts m ON m.id = s.manuscript_id
     WHERE s.id = ? AND s.user_id = ?`,
  )
    .bind(sessionId, user.id)
    .first<SessionRow>();

  if (!row) return null;

  const messages = await env.DB.prepare(
    `SELECT id, role, content, tool_calls_json, tool_results_json, model, provider, created_at
     FROM agent_messages
     WHERE session_id = ?
     ORDER BY created_at ASC, id ASC
     LIMIT 200`,
  )
    .bind(sessionId)
    .all<MessageRow>();

  return {
    ...mapSession(row),
    messages: messages.results.map(mapMessage),
  };
}

export async function loadSessionRow(
  env: Env,
  sessionId: string,
  userId: string,
): Promise<{
  id: string;
  tenant_id: string;
  user_id: string;
  actor_role: Role;
  manuscript_id: string | null;
  title: string;
  status: AgentSessionStatus;
  updated_at: string;
} | null> {
  const row = await env.DB.prepare(
    `SELECT id, tenant_id, user_id, actor_role, manuscript_id, title, status, updated_at
     FROM agent_sessions
     WHERE id = ? AND user_id = ?`,
  )
    .bind(sessionId, userId)
    .first<{
      id: string;
      tenant_id: string;
      user_id: string;
      actor_role: Role;
      manuscript_id: string | null;
      title: string;
      status: AgentSessionStatus;
      updated_at: string;
    }>();

  return row ?? null;
}

export async function appendAgentMessage(
  env: Env,
  input: {
    sessionId: string;
    tenantId: string;
    role: 'user' | 'assistant' | 'system';
    content: string;
    toolCalls?: unknown;
    toolResults?: unknown;
    model?: string | null;
    provider?: string | null;
  },
): Promise<string> {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO agent_messages
       (id, session_id, tenant_id, role, content, tool_calls_json, tool_results_json, model, provider, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      input.sessionId,
      input.tenantId,
      input.role,
      input.content,
      input.toolCalls ? JSON.stringify(input.toolCalls) : null,
      input.toolResults ? JSON.stringify(input.toolResults) : null,
      input.model ?? null,
      input.provider ?? null,
      now,
    )
    .run();

  await env.DB.prepare(
    'UPDATE agent_sessions SET updated_at = ?, status = ? WHERE id = ?',
  )
    .bind(now, input.role === 'assistant' ? 'active' : 'running', input.sessionId)
    .run();

  return id;
}

export async function updateSessionStatus(
  env: Env,
  sessionId: string,
  status: AgentSessionStatus,
): Promise<void> {
  await env.DB.prepare('UPDATE agent_sessions SET status = ?, updated_at = ? WHERE id = ?')
    .bind(status, new Date().toISOString(), sessionId)
    .run();
}

export async function loadSessionMessages(
  env: Env,
  sessionId: string,
): Promise<Array<{ role: 'user' | 'assistant'; content: string }>> {
  const rows = await env.DB.prepare(
    `SELECT role, content
     FROM agent_messages
     WHERE session_id = ? AND role IN ('user', 'assistant')
     ORDER BY created_at DESC, id DESC
     LIMIT 20`,
  )
    .bind(sessionId)
    .all<{ role: 'user' | 'assistant'; content: string }>();

  return rows.results
    .reverse()
    .filter((row) => row.content.trim().length > 0)
    .map((row) => ({
      role: row.role,
      content: row.content.slice(0, 4_000),
    }));
}
