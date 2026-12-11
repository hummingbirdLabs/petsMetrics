import type { SessionUser } from '../../types';
import type { ModelRouter } from './model-router';

export interface ToolContext {
  db: D1Database;
  user: SessionUser;
  tenantId: string;
  manuscriptId?: string;
  question: string;
  router: ModelRouter;
}

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute(ctx: ToolContext, input: Record<string, unknown>): Promise<unknown>;
  summarize?: (output: unknown) => string;
}

export interface ToolTraceEntry {
  tool: string;
  input: Record<string, unknown>;
  summary: string;
  latencyMs: number;
  ok: boolean;
}

export interface ToolExecution {
  ok: boolean;
  output?: unknown;
  error?: string;
  trace: ToolTraceEntry;
}

function summarizeValue(value: unknown): string {
  if (Array.isArray(value)) return `${value.length} items`;
  if (value && typeof value === 'object') return 'ok';
  return String(value);
}

export class ToolRegistry {
  private readonly tools = new Map<string, ToolDefinition>();

  register(tool: ToolDefinition): this {
    this.tools.set(tool.name, tool);
    return this;
  }

  list(): Array<Pick<ToolDefinition, 'name' | 'description' | 'inputSchema'>> {
    return [...this.tools.values()].map(({ name, description, inputSchema }) => ({
      name,
      description,
      inputSchema,
    }));
  }

  async execute(
    name: string,
    input: Record<string, unknown>,
    ctx: ToolContext,
  ): Promise<ToolExecution> {
    const started = Date.now();
    const tool = this.tools.get(name);

    if (!tool) {
      return {
        ok: false,
        error: 'unknown_tool',
        trace: { tool: name, input, summary: 'unknown tool', latencyMs: 0, ok: false },
      };
    }

    try {
      const output = await tool.execute(ctx, input);
      const summary = tool.summarize ? tool.summarize(output) : summarizeValue(output);
      return {
        ok: true,
        output,
        trace: { tool: name, input, summary, latencyMs: Date.now() - started, ok: true },
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'tool_failed';
      return {
        ok: false,
        error: message,
        trace: {
          tool: name,
          input,
          summary: message,
          latencyMs: Date.now() - started,
          ok: false,
        },
      };
    }
  }
}
