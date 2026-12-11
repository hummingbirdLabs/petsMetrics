import type { PolicyCitation, Recommendation } from '@vertex/shared';
import type { ToolTraceEntry } from './registry';

export interface AgentRunInput {
  tenantId: string;
  manuscriptId: string | null;
  actorId: string;
  mode: string;
  intent: string;
  model: string | null;
  question: string;
  answer: string;
  suggestedDecision: Recommendation | null;
  draftLetter: string | null;
  tools: ToolTraceEntry[];
  citations: PolicyCitation[];
  latencyMs: number;
}

export async function recordAgentRun(db: D1Database, input: AgentRunInput): Promise<string> {
  const id = crypto.randomUUID();

  await db
    .prepare(
      `INSERT INTO agent_runs
         (id, tenant_id, manuscript_id, actor_id, mode, intent, model, question, answer,
          suggested_decision, draft_letter, tools_json, citations_json, latency_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.tenantId,
      input.manuscriptId,
      input.actorId,
      input.mode,
      input.intent,
      input.model,
      input.question,
      input.answer,
      input.suggestedDecision,
      input.draftLetter,
      JSON.stringify(input.tools),
      JSON.stringify(input.citations),
      input.latencyMs,
      new Date().toISOString(),
    )
    .run();

  return id;
}

export interface AgentTaskInput {
  tenantId: string;
  manuscriptId: string | null;
  actorId: string;
  actorRole: string;
  taskType: string;
  status: string;
  provider: string | null;
  model: string | null;
  input: unknown;
  deliverable: unknown;
  citations: unknown;
  tools: unknown;
  usage: unknown;
  latencyMs: number;
}

/**
 * Role-agnostic task audit. Unlike agent_runs (editor-only free-form Q&A),
 * this stores a typed deliverable so future author/reviewer/editor tasks share
 * one record shape.
 */
export async function recordAgentTask(db: D1Database, input: AgentTaskInput): Promise<string> {
  const id = crypto.randomUUID();

  await db
    .prepare(
      `INSERT INTO agent_tasks
         (id, tenant_id, manuscript_id, actor_id, actor_role, task_type, status, provider, model,
          input_json, deliverable_json, citations_json, tool_trace_json, usage_json, latency_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.tenantId,
      input.manuscriptId,
      input.actorId,
      input.actorRole,
      input.taskType,
      input.status,
      input.provider,
      input.model,
      JSON.stringify(input.input),
      JSON.stringify(input.deliverable),
      JSON.stringify(input.citations),
      JSON.stringify(input.tools),
      JSON.stringify(input.usage ?? null),
      input.latencyMs,
      new Date().toISOString(),
    )
    .run();

  return id;
}
