import type { Env } from '../../types';
import { loadSessionUser } from '../session';
import { appendAgentMessage, loadSessionMessages, loadSessionRow, updateSessionStatus } from './sessions';
import { describeAgentError, runAgent } from './runner';

export interface AgentQueueMessage {
  sessionId: string;
  userId: string;
  tenantId: string;
}

export async function handleAgentQueue(
  batch: MessageBatch<AgentQueueMessage>,
  env: Env,
): Promise<void> {
  for (const message of batch.messages) {
    const { sessionId, userId } = message.body;

    try {
      const user = await loadSessionUser(env.DB, userId);
      const session = await loadSessionRow(env, sessionId, userId);
      if (!user || !session) {
        message.ack();
        continue;
      }

      const history = await loadSessionMessages(env, session.id);
      const result = await runAgent(env, user, session, history);

      await appendAgentMessage(env, {
        sessionId: session.id,
        tenantId: session.tenant_id,
        role: 'assistant',
        content: result.content,
        toolCalls: result.toolCalls,
        toolResults: result.toolResults,
        model: result.model,
        provider: result.provider,
      });
      await updateSessionStatus(env, session.id, 'active');
      message.ack();
    } catch (error) {
      console.error('agent queue task failed', error);
      await updateSessionStatus(env, sessionId, 'failed');
      await appendAgentMessage(env, {
        sessionId,
        tenantId: message.body.tenantId,
        role: 'assistant',
        content: `后台任务失败：${describeAgentError(error)}`,
        model: null,
        provider: null,
      });
      message.ack();
    }
  }
}
