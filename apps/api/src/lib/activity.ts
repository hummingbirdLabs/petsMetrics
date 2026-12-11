interface ActivityInput {
  tenantId: string;
  manuscriptId: string | null;
  actorId: string | null;
  type: string;
  message: string;
  createdAt?: string;
}

export async function recordActivity(db: D1Database, input: ActivityInput): Promise<void> {
  await db
    .prepare(
      `INSERT INTO activities (id, tenant_id, manuscript_id, actor_id, type, message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      crypto.randomUUID(),
      input.tenantId,
      input.manuscriptId,
      input.actorId,
      input.type,
      input.message,
      input.createdAt ?? new Date().toISOString(),
    )
    .run();
}
