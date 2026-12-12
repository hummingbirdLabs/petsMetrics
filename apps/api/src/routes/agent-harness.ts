import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { AppEnv } from '../types';
import { roleInTenant } from '../lib/session';
import { requireTenantAccess, requireUser } from '../middleware/session';
import {
  appendAgentMessage,
  bindSessionManuscript,
  createAgentSession,
  getAgentSession,
  listAgentSessions,
  loadSessionMessages,
  loadSessionRow,
  updateSessionStatus,
} from '../lib/agent/sessions';
import { describeAgentError, runAgent, streamAgent } from '../lib/agent/runner';

const agentHarness = new Hono<AppEnv>();

interface SessionBody {
  tenantId?: string;
  manuscriptId?: string | null;
  title?: string;
}

interface MessageBody {
  content?: string;
  background?: boolean;
}

const STALE_RUNNING_MS = 2 * 60 * 1000;

/**
 * A dropped client connection terminates the Worker invocation before it can
 * write a final status, so a session left "running" for too long must be
 * reclaimable instead of blocking every later message with 409.
 */
function isBlockedByRunning(session: { status: string; updated_at: string }): boolean {
  if (session.status !== 'running') return false;
  const updatedAt = Date.parse(session.updated_at);
  return Number.isNaN(updatedAt) || Date.now() - updatedAt < STALE_RUNNING_MS;
}

agentHarness.post('/agent/sessions', async (c) => {
  const user = requireUser(c);
  const body = (await c.req.json().catch(() => null)) as SessionBody | null;
  const tenantId = body?.tenantId?.trim();
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  requireTenantAccess(c, tenantId);
  const manuscriptId = body?.manuscriptId?.trim() || null;

  try {
    const session = await createAgentSession(
      c.env,
      user,
      tenantId,
      manuscriptId,
      body?.title ?? null,
    );
    return c.json({ session }, 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'failed';
    return c.json({ error: message === 'forbidden' ? 'forbidden' : 'failed' }, message === 'forbidden' ? 403 : 500);
  }
});

agentHarness.patch('/agent/sessions/:id', async (c) => {
  const user = requireUser(c);
  const body = (await c.req.json().catch(() => null)) as SessionBody | null;
  if (!body || !('manuscriptId' in body)) return c.json({ error: 'missing_manuscript' }, 400);

  const manuscriptId = typeof body.manuscriptId === 'string' ? body.manuscriptId.trim() || null : null;

  try {
    const session = await bindSessionManuscript(c.env, user, c.req.param('id'), manuscriptId);
    if (!session) return c.json({ error: 'not_found' }, 404);
    return c.json({ session });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'failed';
    return c.json({ error: message === 'forbidden' ? 'forbidden' : 'failed' }, message === 'forbidden' ? 403 : 500);
  }
});

agentHarness.get('/agent/sessions', async (c) => {
  const user = requireUser(c);
  const tenantId = c.req.query('tenantId');
  if (!tenantId) return c.json({ error: 'missing_tenant' }, 400);

  requireTenantAccess(c, tenantId);
  const manuscriptId = c.req.query('manuscriptId') || null;
  const sessions = await listAgentSessions(c.env, user, tenantId, manuscriptId);
  return c.json({ sessions });
});

agentHarness.get('/agent/sessions/:id', async (c) => {
  const user = requireUser(c);
  const session = await getAgentSession(c.env, user, c.req.param('id'));
  if (!session) return c.json({ error: 'not_found' }, 404);
  return c.json({ session });
});

agentHarness.post('/agent/sessions/:id/messages', async (c) => {
  const user = requireUser(c);
  const sessionId = c.req.param('id');
  const body = (await c.req.json().catch(() => null)) as MessageBody | null;
  const content = typeof body?.content === 'string' ? body.content.trim() : '';
  if (content.length < 1 || content.length > 4_000) {
    return c.json({ error: 'invalid_message' }, 400);
  }

  const session = await loadSessionRow(c.env, sessionId, user.id);
  if (!session) return c.json({ error: 'not_found' }, 404);
  if (isBlockedByRunning(session)) return c.json({ error: 'session_running' }, 409);
  if (!roleInTenant(user, session.tenant_id)) return c.json({ error: 'forbidden' }, 403);

  await appendAgentMessage(c.env, {
    sessionId: session.id,
    tenantId: session.tenant_id,
    role: 'user',
    content,
  });

  if (body?.background) {
    if (!c.env.AGENT_QUEUE) return c.json({ error: 'queue_not_configured' }, 503);
    try {
      await c.env.AGENT_QUEUE.send({
        sessionId: session.id,
        userId: user.id,
        tenantId: session.tenant_id,
      });
    } catch (error) {
      console.error('agent queue send failed', error);
      await updateSessionStatus(c.env, session.id, 'failed');
      return c.json({ error: 'queue_failed' }, 503);
    }
    await updateSessionStatus(c.env, session.id, 'running');
    return c.json({ queued: true, sessionId: session.id }, 202);
  }

  try {
    const history = await loadSessionMessages(c.env, session.id);
    const result = await runAgent(c.env, user, session, history);
    const messageId = await appendAgentMessage(c.env, {
      sessionId: session.id,
      tenantId: session.tenant_id,
      role: 'assistant',
      content: result.content,
      toolCalls: result.toolCalls,
      toolResults: result.toolResults,
      model: result.model,
      provider: result.provider,
    });
    await updateSessionStatus(c.env, session.id, 'active');

    return c.json({
      sessionId: session.id,
      messageId,
      content: result.content,
      toolCalls: result.toolCalls.map((call, index) => ({
        tool: call.tool,
        input: call.input,
        ok: result.toolResults[index]?.ok ?? false,
        output: result.toolResults[index]?.output,
      })),
      model: result.model,
      provider: result.provider,
    });
  } catch (error) {
    console.error('agent message failed', error);
    await updateSessionStatus(c.env, session.id, 'failed');
    return c.json({ error: 'agent_failed', detail: describeAgentError(error) }, 500);
  }
});

agentHarness.post('/agent/sessions/:id/messages/stream', async (c) => {
  const user = requireUser(c);
  const sessionId = c.req.param('id');
  const body = (await c.req.json().catch(() => null)) as MessageBody | null;
  const content = typeof body?.content === 'string' ? body.content.trim() : '';
  if (content.length < 1 || content.length > 4_000) {
    return c.json({ error: 'invalid_message' }, 400);
  }

  const session = await loadSessionRow(c.env, sessionId, user.id);
  if (!session) return c.json({ error: 'not_found' }, 404);
  if (isBlockedByRunning(session)) return c.json({ error: 'session_running' }, 409);
  if (!roleInTenant(user, session.tenant_id)) return c.json({ error: 'forbidden' }, 403);

  return streamSSE(c, async (stream) => {
    let contentSoFar = '';
    try {
      await appendAgentMessage(c.env, {
        sessionId: session.id,
        tenantId: session.tenant_id,
        role: 'user',
        content,
      });
      await updateSessionStatus(c.env, session.id, 'running');

      const history = await loadSessionMessages(c.env, session.id);
      const result = await streamAgent(c.env, user, session, history, {
        onText: async (delta) => {
          contentSoFar += delta;
          await stream.writeSSE({
            event: 'text',
            data: JSON.stringify({ delta }),
          });
        },
        onToolCall: async (tool, input, toolCallId) => {
          await stream.writeSSE({
            event: 'tool-call',
            data: JSON.stringify({ tool, input, toolCallId }),
          });
        },
        onToolResult: async (tool, ok, toolCallId) => {
          await stream.writeSSE({
            event: 'tool-result',
            data: JSON.stringify({ tool, ok, toolCallId }),
          });
        },
      });

      const partial = result.content || contentSoFar;
      const messageId = await appendAgentMessage(c.env, {
        sessionId: session.id,
        tenantId: session.tenant_id,
        role: 'assistant',
        content: result.error
          ? [partial, `⚠️ ${result.error}`].filter(Boolean).join('\n\n')
          : partial,
        toolCalls: result.toolCalls,
        toolResults: result.toolResults,
        model: result.model,
        provider: result.provider,
      });

      if (result.error) {
        await updateSessionStatus(c.env, session.id, 'failed');
        await stream.writeSSE({
          event: 'error',
          data: JSON.stringify({ message: result.error, messageId }),
        });
        return;
      }

      await updateSessionStatus(c.env, session.id, 'active');
      await stream.writeSSE({
        event: 'done',
        data: JSON.stringify({ messageId }),
      });
    } catch (error) {
      console.error('agent stream failed', error);
      await updateSessionStatus(c.env, session.id, 'failed');
      await stream.writeSSE({
        event: 'error',
        data: JSON.stringify({ message: describeAgentError(error) }),
      });
    }
  });
});

export default agentHarness;
