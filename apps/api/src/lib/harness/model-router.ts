import type { AiBinding, Env } from '../../types';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  maxTokens?: number;
  temperature?: number;
  /** Ask Workers AI to return a JSON object (response_format=json_object). */
  json?: boolean;
  /** Abandon a model call that takes too long so the caller can fall back. */
  timeoutMs?: number;
}

export interface ChatResult {
  text: string;
  model: string;
}

export interface EmbeddingResult {
  vectors: number[][];
  model: string;
}

const DEFAULT_CHAT_TIMEOUT_MS = 45_000;

/** Reject after `ms` while keeping the underlying promise handled. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('ai_timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * Thin model router over Workers AI. The primary and fallback model names come
 * from env; every call reports which model actually answered.
 */
export class ModelRouter {
  private readonly chatModels: string[];
  private readonly embeddingModels: string[];

  constructor(
    private readonly ai: AiBinding | undefined,
    options: { chatModels: string[]; embeddingModels: string[] },
  ) {
    this.chatModels = options.chatModels.filter(Boolean);
    this.embeddingModels = options.embeddingModels.filter(Boolean);
  }

  get available(): boolean {
    return Boolean(this.ai) && this.chatModels.length > 0;
  }

  get canEmbed(): boolean {
    return Boolean(this.ai) && this.embeddingModels.length > 0;
  }

  async chat(messages: ChatMessage[], options: ChatOptions = {}): Promise<ChatResult | null> {
    if (!this.ai) return null;

    for (const model of this.chatModels) {
      try {
        const inputs: Record<string, unknown> = {
          messages,
          max_tokens: options.maxTokens ?? 700,
          temperature: options.temperature ?? 0.2,
        };
        if (options.json) inputs.response_format = { type: 'json_object' };

        const result = await withTimeout(
          this.ai.run(model, inputs),
          options.timeoutMs ?? DEFAULT_CHAT_TIMEOUT_MS,
        );
        const text = typeof result.response === 'string' ? result.response.trim() : '';
        if (text) return { text, model };
      } catch (error) {
        console.error(`model router: chat model failed (${model})`, error);
      }
    }

    return null;
  }

  async embed(texts: string[]): Promise<EmbeddingResult | null> {
    if (!this.ai || texts.length === 0) return null;

    for (const model of this.embeddingModels) {
      try {
        const result = await this.ai.run(model, { text: texts });
        if (Array.isArray(result.data) && result.data.length === texts.length) {
          return { vectors: result.data, model };
        }
      } catch (error) {
        console.error(`model router: embedding model failed (${model})`, error);
      }
    }

    return null;
  }
}

export function createModelRouter(env: Env): ModelRouter {
  const chatModels = [
    env.AI_CHAT_MODEL || '@cf/meta/llama-3.1-8b-instruct',
    env.AI_CHAT_FALLBACK_MODEL || '',
  ].filter(Boolean);

  const embeddingModels = [
    env.AI_EMBEDDING_MODEL || '@cf/baai/bge-m3',
    env.AI_EMBEDDING_FALLBACK_MODEL || '',
  ].filter(Boolean);

  return new ModelRouter(env.AI, { chatModels, embeddingModels });
}
