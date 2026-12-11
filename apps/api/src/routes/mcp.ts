import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv, Env, SessionUser } from '../types';
import { lookupDoi, verifyReferences } from '../lib/crossref';
import { loadManuscriptText } from '../lib/fulltext';
import { isEditorRole, roleInTenant } from '../lib/session';
import { requireUser } from '../middleware/session';

/**
 * Minimal MCP (Model Context Protocol) endpoint over Streamable HTTP.
 * It exposes the Crossref tools so any MCP client can verify references against
 * the same implementation the in-product agent uses.
 */
const mcp = new Hono<AppEnv>();

const PROTOCOL_VERSION = '2025-06-18';
const SERVER_INFO = { name: 'future-vertex-crossref', version: '0.1.0' };

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const TOOL_DEFINITIONS = [
  {
    name: 'crossref_lookup_doi',
    description:
      'Resolve one DOI against Crossref. Returns title, authors, journal, year and retraction status.',
    inputSchema: {
      type: 'object',
      properties: {
        doi: { type: 'string', description: 'DOI, for example 10.1103/PhysRevLett.116.061102' },
      },
      required: ['doi'],
      additionalProperties: false,
    },
  },
  {
    name: 'crossref_verify_references',
    description:
      'Verify a manuscript reference list against Crossref. Returns one status per reference (verified, matched, retracted, doi_mismatch, not_found) with DOI links and Crossref metadata.',
    inputSchema: {
      type: 'object',
      properties: {
        manuscriptId: {
          type: 'string',
          description: 'Manuscript id visible to the authenticated user',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 20,
          description: 'How many references to check (default 5)',
        },
      },
      required: ['manuscriptId'],
      additionalProperties: false,
    },
  },
] as const;

function rpcResult(id: JsonRpcRequest['id'], result: unknown) {
  return { jsonrpc: '2.0', id: id ?? null, result };
}

function rpcError(id: JsonRpcRequest['id'], code: number, message: string) {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } };
}

function toolText(value: unknown, isError = false) {
  return {
    content: [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    isError,
  };
}

async function canReadManuscript(
  env: Env,
  user: SessionUser,
  manuscriptId: string,
): Promise<{ id: string; tenant_id: string; author_id: string } | null> {
  const manuscript = await env.DB.prepare(
    'SELECT id, tenant_id, author_id FROM manuscripts WHERE id = ?',
  )
    .bind(manuscriptId)
    .first<{ id: string; tenant_id: string; author_id: string }>();
  if (!manuscript) return null;

  const role = roleInTenant(user, manuscript.tenant_id);
  if (!role) return null;
  if (isEditorRole(role) || manuscript.author_id === user.id) return manuscript;

  const assignment = await env.DB.prepare(
    "SELECT 1 AS ok FROM reviews WHERE manuscript_id = ? AND reviewer_id = ? AND status IN ('invited', 'accepted', 'completed') LIMIT 1",
  )
    .bind(manuscriptId, user.id)
    .first<{ ok: number }>();

  return assignment ? manuscript : null;
}

async function callTool(
  c: Context<AppEnv>,
  name: string,
  args: Record<string, unknown>,
): Promise<ReturnType<typeof toolText>> {
  const user = requireUser(c);

  if (name === 'crossref_lookup_doi') {
    const doi = typeof args.doi === 'string' ? args.doi.trim() : '';
    if (!doi) return toolText({ error: 'missing_doi' }, true);

    const record = await lookupDoi(c.env, doi);
    if (!record) {
      return toolText(
        { found: false, doi, note: 'No Crossref record was found for this DOI.' },
        true,
      );
    }
    return toolText({ found: true, record }, false);
  }

  if (name === 'crossref_verify_references') {
    const manuscriptId = typeof args.manuscriptId === 'string' ? args.manuscriptId.trim() : '';
    if (!manuscriptId) return toolText({ error: 'missing_manuscript_id' }, true);

    const manuscript = await canReadManuscript(c.env, user, manuscriptId);
    if (!manuscript) return toolText({ error: 'not_found_or_forbidden' }, true);

    const text = await loadManuscriptText(c.env, manuscriptId, manuscript.tenant_id);
    if (!text) return toolText({ error: 'full_text_missing' }, true);

    const limit =
      typeof args.limit === 'number' && Number.isFinite(args.limit)
        ? Math.trunc(args.limit)
        : undefined;
    const report = await verifyReferences(c.env, text, { limit });
    return toolText(report, false);
  }

  return toolText({ error: `unknown_tool:${name}` }, true);
}

mcp.post('/mcp', async (c) => {
  requireUser(c);

  const body = (await c.req.json().catch(() => null)) as JsonRpcRequest | null;
  if (!body || body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
    return c.json(rpcError(null, -32600, 'invalid_request'), 400);
  }

  // Notifications (no id) are acknowledged without a body.
  if (body.id === undefined && body.method.startsWith('notifications/')) {
    return c.body(null, 202);
  }

  if (body.method === 'initialize') {
    return c.json(
      rpcResult(body.id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
      }),
    );
  }

  if (body.method === 'ping') {
    return c.json(rpcResult(body.id, {}));
  }

  if (body.method === 'tools/list') {
    return c.json(rpcResult(body.id, { tools: TOOL_DEFINITIONS }));
  }

  if (body.method === 'tools/call') {
    const params = body.params ?? {};
    const name = typeof params.name === 'string' ? params.name : '';
    const args = (params.arguments ?? {}) as Record<string, unknown>;
    if (!name) return c.json(rpcError(body.id, -32602, 'missing_tool_name'));

    return c.json(rpcResult(body.id, await callTool(c, name, args)));
  }

  return c.json(rpcError(body.id, -32601, `method_not_found:${body.method}`));
});

export default mcp;
