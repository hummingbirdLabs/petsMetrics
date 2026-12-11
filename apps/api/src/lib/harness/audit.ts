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
