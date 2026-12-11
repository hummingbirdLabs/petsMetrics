import type { ChatMessage } from './model-router';
import type { ToolContext, ToolRegistry, ToolTraceEntry } from './registry';
import { parseJsonObject } from './json';

export interface WorkflowStep {
  tool: string;
  input?: Record<string, unknown>;
}

export interface WorkflowResult {
  outputs: Record<string, unknown>;
  traces: ToolTraceEntry[];
}

/** Deterministic plan: the code decides which tools run, in which order. */
export async function runWorkflow(
  registry: ToolRegistry,
  ctx: ToolContext,
  steps: WorkflowStep[],
): Promise<WorkflowResult> {
  const outputs: Record<string, unknown> = {};
  const traces: ToolTraceEntry[] = [];

  for (const step of steps) {
    const result = await registry.execute(step.tool, step.input ?? {}, ctx);
    traces.push(result.trace);
    if (result.ok) outputs[step.tool] = result.output;
  }

  return { outputs, traces };
}

export interface BoundedAgentResult {
  final: Record<string, unknown> | null;
  outputs: Record<string, unknown>;
  traces: ToolTraceEntry[];
  model: string | null;
}

/**
 * Bounded read-only agent: the model may choose tools from the registry,
 * but only within a fixed allowlist and max step budget.
 */
export async function runBoundedAgent({
  registry,
  ctx,
  system,
  user,
  maxSteps = 4,
}: {
  registry: ToolRegistry;
  ctx: ToolContext;
  system: string;
  user: string;
  maxSteps?: number;
}): Promise<BoundedAgentResult> {
  if (!ctx.router.available) {
    return { final: null, outputs: {}, traces: [], model: null };
  }

  const toolList = registry
    .list()
    .map(
      (tool) =>
        `- ${tool.name}: ${tool.description}\n  input schema: ${JSON.stringify(tool.inputSchema)}`,
    )
    .join('\n');

  const messages: ChatMessage[] = [
    {
      role: 'system',
      content: `${system}

Available tools:
${toolList}

Respond with JSON only.
To call a tool: {"action":"tool","tool":"<name>","input":{...}}
To finish: {"action":"final","answer":"...","recommendedAction":"...","suggestedDecision":"","draftLetter":""}
Never claim an action was taken. Never invent facts.`,
    },
    { role: 'user', content: user },
  ];

  const outputs: Record<string, unknown> = {};
  const traces: ToolTraceEntry[] = [];
  let model: string | null = null;

  for (let step = 0; step < maxSteps; step += 1) {
    const result = await ctx.router.chat(messages, { maxTokens: 800, temperature: 0.1 });
    if (!result) break;
    model = result.model;
    messages.push({ role: 'assistant', content: result.text });

    const parsed = parseJsonObject(result.text);
    if (!parsed) break;

    const action =
      typeof parsed.action === 'string'
        ? parsed.action
        : typeof parsed.answer === 'string'
          ? 'final'
          : '';

    if (action === 'final') {
      return { final: parsed, outputs, traces, model };
    }

    if (action === 'tool' && typeof parsed.tool === 'string') {
      const input =
        parsed.input && typeof parsed.input === 'object' && !Array.isArray(parsed.input)
          ? (parsed.input as Record<string, unknown>)
          : {};
      const executed = await registry.execute(parsed.tool, input, ctx);
      traces.push(executed.trace);
      if (executed.ok) outputs[parsed.tool] = executed.output;

      const observation = JSON.stringify(
        executed.ok ? executed.output : { error: executed.error },
      ).slice(0, 6000);
      messages.push({ role: 'user', content: `Observation from ${parsed.tool}:\n${observation}` });
      continue;
    }

    break;
  }

  return { final: null, outputs, traces, model };
}
