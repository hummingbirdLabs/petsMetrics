import { createDeepSeek } from '@ai-sdk/deepseek';
import { ToolLoopAgent, isStepCount } from 'ai';
import type { ModelMessage } from 'ai';
import type { Role } from '@vertex/shared';
import type { Env, SessionUser } from '../../types';
import { createModelRouter } from '../harness/model-router';
import { roleInTenant } from '../session';
import { buildAgentTools } from './tools';

const MAX_STEPS = 8;
const MAX_OUTPUT_TOKENS = 2_400;

export interface AgentRunResult {
  content: string;
  toolCalls: Array<{ tool: string; input: unknown }>;
  toolResults: Array<{ tool: string; ok: boolean; output?: unknown; error?: string }>;
  model: string;
  provider: string;
  /** Set when the run stopped early; partial content and tool trace are kept. */
  error?: string;
}

export interface AgentStreamCallbacks {
  onText: (delta: string) => void | Promise<void>;
  onToolCall: (tool: string, input: unknown, toolCallId: string) => void | Promise<void>;
  onToolResult: (tool: string, ok: boolean, toolCallId: string) => void | Promise<void>;
}

const SUBREQUEST_LIMIT = /too many subrequests/i;

/**
 * Turn provider/runtime failures into something the UI can show. The generic
 * "check your DeepSeek config" message hid real causes such as a Worker
 * invocation running out of subrequests.
 */
export function describeAgentError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const statusCode =
    typeof (error as { statusCode?: unknown })?.statusCode === 'number'
      ? (error as { statusCode: number }).statusCode
      : null;

  if (message === 'deepseek_not_configured') {
    return '未配置 DeepSeek API Key，Agent 无法运行。';
  }
  if (SUBREQUEST_LIMIT.test(message)) {
    return '本次任务调用的外部服务过多（Cloudflare 单次请求子请求额度已用尽），已中止。请把任务拆成更小的步骤重试。';
  }
  if (statusCode === 401 || statusCode === 403) {
    return 'DeepSeek 鉴权失败（401/403），请检查 API Key 配置。';
  }
  if (statusCode === 429) {
    return 'DeepSeek 触发限流（429），请稍后重试。';
  }
  if (statusCode !== null && statusCode >= 500) {
    return `DeepSeek 服务暂时不可用（${statusCode}），请稍后重试。`;
  }
  if (error instanceof Error && (error.name === 'AbortError' || /timed? ?out/i.test(message))) {
    return '模型请求超时，请重试。';
  }
  return message ? `Agent 运行失败：${message}` : 'Agent 运行失败，请重试。';
}

interface AgentSessionContext {
  id: string;
  tenant_id: string;
  user_id: string;
  actor_role: Role;
  manuscript_id: string | null;
  title: string;
}

function systemPrompt(
  role: Role | null,
  session: AgentSessionContext,
  userId: string,
): string {
  const editor = role === 'editor' || role === 'owner' || role === 'platform_admin';
  const reviewer = role === 'reviewer';

  const roleRules = editor
    ? 'You are an editor. You may invite reviewers and submit editorial decisions directly when the user asks.'
    : reviewer
      ? 'You are the assigned reviewer. You may accept the review invitation and submit your own report directly when the user asks. You must not read other reviewers’ comments; the tools enforce this.'
      : 'You are working on the author’s own manuscript. You may analyse it and explain policy, but you cannot submit reviews or editorial decisions.';

  return [
    'You are the Future Vertex publishing agent, a task-executing harness inside an academic publishing system.',
    roleRules,
    'Use the available tools instead of guessing. Before making claims about the manuscript content, call manuscript_fulltext_search.',
    'When asked about references, citations or DOIs, call crossref_verify_references (whole list) or crossref_lookup_doi (one DOI) and report the Crossref status with doi.org links.',
    'Write tools execute immediately and are audited. Only call a write tool when the user explicitly asks for that action.',
    'Never claim an action was taken unless the tool result contains ok: true.',
    'Never reveal reviewer identities, editor identities, confidential editorial notes, or other tenants’ data.',
    'When you mention policy, name the policy title and section.',
    `The current user id is ${userId}.`,
    session.manuscript_id
      ? `This session is scoped to manuscript ${session.manuscript_id}. The title is: ${session.title}.`
      : 'This session is not scoped to a manuscript. When the user refers to a manuscript, call manuscript_list first, then pass the matching id to manuscript_read or manuscript_fulltext_search. If manuscript_list returns exactly one manuscript, use it without asking; otherwise ask which one. Never say you cannot access the manuscript before calling manuscript_list. The user can also bind a manuscript to this session from the chat header.',
    'Be concise, practical and explicit about what you did.',
  ].join('\n');
}

export function createAgent(env: Env, user: SessionUser, session: AgentSessionContext) {
  const apiKey = env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) throw new Error('deepseek_not_configured');

  const role = roleInTenant(user, session.tenant_id);
  const modelId = env.DEEPSEEK_MODEL?.trim() || 'deepseek-chat';
  const deepseek = createDeepSeek({
    apiKey,
    baseURL: env.DEEPSEEK_BASE_URL?.trim() || undefined,
  });

  const tools = buildAgentTools({
    env,
    user,
    role,
    tenantId: session.tenant_id,
    manuscriptId: session.manuscript_id,
    router: createModelRouter(env),
  });

  const agent = new ToolLoopAgent({
    model: deepseek(modelId),
    instructions: systemPrompt(role, session, user.id),
    tools,
    stopWhen: isStepCount(MAX_STEPS),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    temperature: 0.2,
    maxRetries: 0,
  });

  return { agent, model: modelId, provider: 'deepseek' as const };
}

export async function runAgent(
  env: Env,
  user: SessionUser,
  session: AgentSessionContext,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
): Promise<AgentRunResult> {
  const { agent, model, provider } = createAgent(env, user, session);
  const messages: ModelMessage[] = history.map((message) => ({
    role: message.role,
    content: message.content,
  }));

  const result = await agent.generate({ messages });

  const calls = result.toolCalls.map((call) => ({
    tool: call.toolName,
    input: call.input,
    toolCallId: call.toolCallId,
  }));
  const results = result.toolResults.map((item) => ({
    tool: item.toolName,
    output: item.output,
    toolCallId: item.toolCallId,
  }));

  return {
    content: result.text,
    toolCalls: calls.map((call) => ({ tool: call.tool, input: call.input })),
    toolResults: calls.map((call) => {
      const matched = results.find((item) => item.toolCallId === call.toolCallId);
      const output = matched?.output;
      const failed =
        output &&
        typeof output === 'object' &&
        'ok' in output &&
        (output as { ok?: unknown }).ok === false;
      return {
        tool: call.tool,
        ok: Boolean(matched) && !failed,
        output,
      };
    }),
    model,
    provider,
  };
}

export async function streamAgent(
  env: Env,
  user: SessionUser,
  session: AgentSessionContext,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  callbacks: AgentStreamCallbacks,
): Promise<AgentRunResult> {
  const { agent, model, provider } = createAgent(env, user, session);
  const messages: ModelMessage[] = history.map((message) => ({
    role: message.role,
    content: message.content,
  }));

  const result = await agent.stream({ messages });
  const calls: Array<{ tool: string; input: unknown }> = [];
  const results: Array<{ tool: string; ok: boolean; output?: unknown; error?: string }> = [];
  let content = '';

  const finish = (error?: string): AgentRunResult => ({
    content,
    toolCalls: calls,
    toolResults: results,
    model,
    provider,
    error,
  });

  try {
    for await (const part of result.fullStream) {
      if (part.type === 'text-delta') {
        content += part.text;
        await callbacks.onText(part.text);
        continue;
      }

      if (part.type === 'tool-call') {
        const input = (part as { input?: unknown }).input ?? {};
        calls.push({ tool: part.toolName, input });
        await callbacks.onToolCall(part.toolName, input, part.toolCallId);
        continue;
      }

      if (part.type === 'tool-result') {
        const output = (part as { output?: unknown }).output;
        const failed =
          output &&
          typeof output === 'object' &&
          'ok' in output &&
          (output as { ok?: unknown }).ok === false;
        results.push({ tool: part.toolName, ok: !failed, output });
        await callbacks.onToolResult(part.toolName, !failed, part.toolCallId);
        continue;
      }

      if (part.type === 'tool-error') {
        const error = (part as { error?: unknown }).error;
        results.push({
          tool: part.toolName,
          ok: false,
          error: error instanceof Error ? error.message : 'tool_failed',
        });
        await callbacks.onToolResult(part.toolName, false, part.toolCallId);
        continue;
      }

      if (part.type === 'error') {
        const error = (part as { error?: unknown }).error;
        throw error instanceof Error ? error : new Error('agent_stream_error');
      }
    }
  } catch (error) {
    console.error('agent stream failed', error);
    return finish(describeAgentError(error));
  }

  return finish();
}
