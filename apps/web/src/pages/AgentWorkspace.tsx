import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import type {
  AgentSessionDetail,
  AgentSessionSummary,
  ManuscriptSummary,
} from '@vertex/shared';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Icon } from '../components/Icon';
import { Markdown } from '../components/Markdown';
import { formatDate } from '../lib/format';

const QUICK_PROMPTS: Record<string, string[]> = {
  author: ['agentWs.qAuthor1', 'agentWs.qAuthor2'],
  reviewer: ['agentWs.qReviewer1', 'agentWs.qReviewer2'],
  editor: ['agentWs.qEditor1', 'agentWs.qEditor2'],
  owner: ['agentWs.qEditor1', 'agentWs.qEditor2'],
  platform_admin: ['agentWs.qEditor1', 'agentWs.qEditor2'],
};

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface LiveToolChip {
  id?: string;
  tool: string;
  ok: boolean;
}

function lastPendingIndex(tools: LiveToolChip[], tool: string): number {
  for (let index = tools.length - 1; index >= 0; index -= 1) {
    if (tools[index].tool === tool && !tools[index].ok) return index;
  }
  return -1;
}

export function AgentWorkspace() {
  const { boot } = useAuth();
  const { t, locale } = useI18n();
  const [searchParams] = useSearchParams();
  const queryManuscriptId = searchParams.get('manuscriptId');

  const [sessions, setSessions] = useState<AgentSessionSummary[]>([]);
  const [manuscripts, setManuscripts] = useState<ManuscriptSummary[]>([]);
  const [active, setActive] = useState<AgentSessionDetail | null>(null);
  const [selectedManuscriptId, setSelectedManuscriptId] = useState(queryManuscriptId ?? '');
  const [bindManuscriptId, setBindManuscriptId] = useState('');
  const [binding, setBinding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [background, setBackground] = useState(false);
  const [streaming, setStreaming] = useState('');
  const [liveTools, setLiveTools] = useState<LiveToolChip[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const autoOpened = useRef(false);

  const tenantId = boot?.activeTenant?.id ?? '';
  const role = boot?.role ?? 'author';

  useEffect(() => {
    if (!tenantId) return;
    setLoadingSessions(true);
    Promise.all([
      api.agentSessions({ tenantId }),
      api.manuscripts({ tenantId }),
    ])
      .then(([sessionResult, manuscriptResult]) => {
        setSessions(sessionResult.sessions);
        setManuscripts(manuscriptResult.manuscripts);
        // An author asking the agent about "my manuscript" expects it to be
        // readable, so default the new-session selector to the latest one.
        if (queryManuscriptId || role !== 'author') return;
        setSelectedManuscriptId((current) => current || manuscriptResult.manuscripts[0]?.id || '');
      })
      .catch(() => setError(t('agentWs.error')))
      .finally(() => setLoadingSessions(false));
  }, [tenantId]);

  useEffect(() => {
    if (!tenantId || !queryManuscriptId || autoOpened.current || loadingSessions) return;
    autoOpened.current = true;

    const existing = sessions.find((session) => session.manuscriptId === queryManuscriptId);
    if (existing) {
      void openSession(existing.id);
      return;
    }

    api
      .createAgentSession({ tenantId, manuscriptId: queryManuscriptId })
      .then((result) => {
        setActive(result.session);
        setSessions((previous) => [result.session, ...previous]);
      })
      .catch(() => setError(t('agentWs.error')));
  }, [tenantId, queryManuscriptId, sessions, loadingSessions]);

  if (!boot || !boot.activeTenant) return null;

  async function openSession(sessionId: string) {
    setError(null);
    try {
      const result = await api.agentSession(sessionId);
      setActive(result.session);
      setSelectedManuscriptId(result.session.manuscriptId ?? '');
      setBindManuscriptId('');
      setStreaming('');
      setLiveTools([]);
    } catch {
      setError(t('agentWs.error'));
    }
  }

  async function createSession(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const result = await api.createAgentSession({
        tenantId,
        manuscriptId: selectedManuscriptId || null,
        title: newTitle.trim() || undefined,
      });
      setActive(result.session);
      setSessions((previous) => [result.session, ...previous]);
      setNewTitle('');
    } catch {
      setError(t('agentWs.error'));
    }
  }

  async function bindManuscript(manuscriptId: string) {
    if (!active || !manuscriptId) return;
    setBinding(true);
    setError(null);
    try {
      const result = await api.bindAgentSessionManuscript(active.id, manuscriptId);
      setActive(result.session);
      setSessions((previous) =>
        previous.map((session) =>
          session.id === result.session.id
            ? {
                ...session,
                manuscriptId: result.session.manuscriptId,
                manuscriptCode: result.session.manuscriptCode,
                manuscriptTitle: result.session.manuscriptTitle,
                title: result.session.title,
              }
            : session,
        ),
      );
      setBindManuscriptId('');
    } catch {
      setError(t('agentWs.error'));
    } finally {
      setBinding(false);
    }
  }

  function applySseChunk(
    chunk: string,
    state: { text: string; tools: LiveToolChip[]; error: string | null },
    onDone: () => void,
  ) {
    let event = 'message';
    let data = '';
    for (const line of chunk.split('\n')) {
      if (line.startsWith('event: ')) event = line.slice(7).trim();
      else if (line.startsWith('data: ')) data += line.slice(6);
    }
    if (!data) return;

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(data) as Record<string, unknown>;
    } catch {
      return;
    }

    if (event === 'text' && typeof parsed.delta === 'string') {
      state.text += parsed.delta;
      setStreaming(state.text);
      return;
    }

    if (event === 'tool-call') {
      const tool = typeof parsed.tool === 'string' ? parsed.tool : 'tool';
      const id = typeof parsed.toolCallId === 'string' ? parsed.toolCallId : undefined;
      state.tools = [...state.tools, { id, tool, ok: false }];
      setLiveTools(state.tools);
      return;
    }

    if (event === 'tool-result') {
      const tool = typeof parsed.tool === 'string' ? parsed.tool : 'tool';
      const id = typeof parsed.toolCallId === 'string' ? parsed.toolCallId : undefined;
      const ok = parsed.ok === true;
      const index = id
        ? state.tools.findIndex((item) => item.id === id)
        : lastPendingIndex(state.tools, tool);
      if (index >= 0) {
        state.tools = state.tools.map((item, itemIndex) =>
          itemIndex === index ? { ...item, ok } : item,
        );
        setLiveTools(state.tools);
      }
      return;
    }

    if (event === 'done') onDone();

    if (event === 'error') {
      state.error = typeof parsed.message === 'string' ? parsed.message : t('agentWs.error');
    }
  }

  async function send(content: string) {
    if (!active || sending) return;
    const text = content.trim();
    if (!text) return;

    setSending(true);
    setError(null);
    setStreaming('');
    setLiveTools([]);
    setInput('');

    try {
      if (background) {
        await api.agentMessage(active.id, text, true);
        for (let step = 0; step < 90; step += 1) {
          await delay(2_000);
          const refreshed = await api.agentSession(active.id);
          setActive(refreshed.session);
          if (refreshed.session.status !== 'running') break;
        }
        setSessions(await api.agentSessions({ tenantId }).then((result) => result.sessions));
        return;
      }

      const response = await api.agentMessageStream(active.id, text);
      const reader = response.body?.getReader();
      if (!reader) throw new Error('no_stream');

      const decoder = new TextDecoder();
      const state = { text: '', tools: [] as LiveToolChip[], error: null as string | null };
      let buffer = '';
      let finished = false;

      while (!finished) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() ?? '';

        for (const chunk of chunks) {
          applySseChunk(chunk, state, () => {
            finished = true;
          });
        }
      }

      if (state.error) setError(state.error);

      const refreshed = await api.agentSession(active.id);
      setActive(refreshed.session);
      setStreaming('');
      setLiveTools([]);
      setSessions(await api.agentSessions({ tenantId }).then((result) => result.sessions));
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.status === 409
          ? t('agentWs.running')
          : t('agentWs.error'),
      );
    } finally {
      setSending(false);
    }
  }

  const quickPrompts = QUICK_PROMPTS[role] ?? QUICK_PROMPTS.author;

  return (
    <div className="page agent-workspace-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">{t('nav.agent')}</div>
          <h2>{t('agentWs.title')}</h2>
          <p className="page-subtitle">{t('agentWs.subtitle')}</p>
        </div>
      </div>

      <div className="agent-workspace">
        <aside className="agent-sidebar">
          <form className="agent-new-session" onSubmit={(event) => void createSession(event)}>
            <h4>{t('agentWs.newSession')}</h4>
            <label className="field">
              <span>{t('agentWs.manuscript')}</span>
              <select
                value={selectedManuscriptId}
                onChange={(event) => setSelectedManuscriptId(event.target.value)}
              >
                <option value="">{t('agentWs.noManuscript')}</option>
                {manuscripts.map((manuscript) => (
                  <option key={manuscript.id} value={manuscript.id}>
                    {manuscript.code} · {manuscript.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t('agentWs.titleOptional')}</span>
              <input value={newTitle} onChange={(event) => setNewTitle(event.target.value)} />
            </label>
            <button type="submit" className="btn btn-primary btn-sm">
              {t('agentWs.create')}
            </button>
          </form>

          <div className="agent-session-list">
            <div className="agent-sidebar-label">{t('agentWs.sessions')}</div>
            {loadingSessions && <span className="spinner" />}
            {!loadingSessions && sessions.length === 0 && (
              <p className="muted">{t('agentWs.emptySessions')}</p>
            )}
            {sessions.map((session) => (
              <button
                key={session.id}
                type="button"
                className={`agent-session-item${active?.id === session.id ? ' active' : ''}`}
                onClick={() => void openSession(session.id)}
              >
                <strong>{session.title}</strong>
                <span>
                  {session.manuscriptCode ? `${session.manuscriptCode} · ` : ''}
                  {t(`agentWs.${session.status}`)} · {session.messageCount}
                </span>
              </button>
            ))}
          </div>
        </aside>

        <section className="agent-chat card">
          {!active ? (
            <div className="state-card state-card-inline assistant-empty">
              <Icon name="sparkles" size={26} />
              <p>{t('agentWs.noManuscriptSelected')}</p>
            </div>
          ) : (
            <>
              <header className="agent-chat-head">
                <div>
                  <h3>{active.title}</h3>
                  <p className="muted">
                    {active.manuscriptCode ?? t('agentWs.noManuscript')} ·{' '}
                    {t(`agentWs.${active.status}`)}
                  </p>
                  {!active.manuscriptId && (
                    <div className="agent-bind-row">
                      <select
                        value={bindManuscriptId}
                        onChange={(event) => setBindManuscriptId(event.target.value)}
                      >
                        <option value="">{t('agentWs.chooseManuscript')}</option>
                        {manuscripts.map((manuscript) => (
                          <option key={manuscript.id} value={manuscript.id}>
                            {manuscript.code} · {manuscript.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={!bindManuscriptId || binding}
                        onClick={() => void bindManuscript(bindManuscriptId)}
                      >
                        {t('agentWs.bindManuscript')}
                      </button>
                    </div>
                  )}
                </div>
                <span className="mode-badge mode-extractive">{t('agentWs.writeWarning')}</span>
              </header>

              <div className="agent-messages">
                {active.messages.map((message) => (
                  <div key={message.id} className={`agent-message agent-message-${message.role}`}>
                    <div className="agent-message-body">
                      {message.content &&
                        (message.role === 'assistant' ? (
                          <Markdown>{message.content}</Markdown>
                        ) : (
                          <p>{message.content}</p>
                        ))}
                      {message.toolCalls.length > 0 && (
                        <div className="tool-chips">
                          {message.toolCalls.map((toolCall, index) => (
                            <span
                              key={`${toolCall.tool}-${index}`}
                              className={`tool-chip${toolCall.ok ? '' : ' tool-chip-failed'}`}
                            >
                              {toolCall.tool} {toolCall.ok ? '✓' : '×'}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {(streaming || liveTools.length > 0) && (
                  <div className="agent-message agent-message-assistant">
                    <div className="agent-message-body">
                      {streaming && <Markdown>{streaming}</Markdown>}
                      {liveTools.length > 0 && (
                        <div className="tool-chips">
                          {liveTools.map((toolCall, index) => (
                            <span
                              key={`${toolCall.tool}-${index}`}
                              className={`tool-chip${toolCall.ok ? '' : ' tool-chip-failed'}`}
                            >
                              {toolCall.tool} {toolCall.ok ? '✓' : '…'}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {!sending && active.messages.length === 0 && (
                  <div className="state-card state-card-inline assistant-empty">
                    <Icon name="sparkles" size={26} />
                    <p>{t('agentWs.emptyChat')}</p>
                  </div>
                )}

                {active.status === 'running' && !streaming && (
                  <div className="state-card state-card-inline">
                    <span className="spinner" />
                    <p>{t('agentWs.running')}</p>
                  </div>
                )}
              </div>

              {error && <p className="form-error">{error}</p>}

              <div className="agent-composer">
                <div className="suggestion-row">
                  {quickPrompts.map((key) => (
                    <button
                      key={key}
                      type="button"
                      className="suggestion-chip"
                      disabled={sending}
                      onClick={() => void send(t(key))}
                    >
                      {t(key)}
                    </button>
                  ))}
                </div>

                <form
                  className="ask-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void send(input);
                  }}
                >
                  <textarea
                    rows={3}
                    maxLength={4_000}
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    placeholder={t('agentWs.placeholder')}
                  />
                  <div className="ask-actions">
                    <label className="agent-background-toggle">
                      <input
                        type="checkbox"
                        checked={background}
                        onChange={(event) => setBackground(event.target.checked)}
                      />
                      {t('agentWs.background')}
                    </label>
                    <span className="muted">{input.length}/4000</span>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={sending || input.trim().length === 0}
                    >
                      {sending ? t('agentWs.sending') : t('agentWs.send')}
                    </button>
                  </div>
                </form>
                <p className="assistant-disclaimer">
                  {t('agentWs.backgroundHint')} · {formatDate(active.updatedAt, locale)}
                </p>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
