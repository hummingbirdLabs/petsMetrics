import type { Role } from '@vertex/shared';

export interface AiBinding {
  run(
    model: string,
    inputs: Record<string, unknown>,
  ): Promise<{ data?: number[][]; response?: string }>;
}

export interface Env {
  DB: D1Database;
  MANUSCRIPTS: R2Bucket;
  JWT_SECRET: string;
  ASSETS?: Fetcher;
  AI?: AiBinding;
  AI_CHAT_MODEL?: string;
  AI_CHAT_FALLBACK_MODEL?: string;
  AI_EMBEDDING_MODEL?: string;
  AI_EMBEDDING_FALLBACK_MODEL?: string;
  DEEPSEEK_API_KEY?: string;
  DEEPSEEK_BASE_URL?: string;
  DEEPSEEK_MODEL?: string;
  AGENT_QUEUE?: Queue;
  RAG_SCAN_LIMIT?: string;
  CROSSREF_MAILTO?: string;
}

export type TenantRole = Exclude<Role, 'platform_admin'>;

export interface MembershipRecord {
  tenantId: string;
  journalId: string | null;
  role: TenantRole;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  title: string | null;
  affiliation: string | null;
  platformAdmin: boolean;
  locale: string;
  memberships: MembershipRecord[];
}

export interface SessionPayload {
  sub: string;
  tid?: string;
  iat: number;
  exp: number;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    user: SessionUser;
    session: SessionPayload;
  };
};
