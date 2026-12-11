import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { PolicyAnswerResponse } from '@vertex/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Icon } from '../components/Icon';

const SUGGESTIONS = ['assistant.q1', 'assistant.q2', 'assistant.q3', 'assistant.q4'];

export function PolicyAssistant() {
  const { boot, activeJournalId } = useAuth();
  const { t } = useI18n();
  const [journalId, setJournalId] = useState(activeJournalId ?? '');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<PolicyAnswerResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    setJournalId(activeJournalId ?? '');
    setAnswer(null);
  }, [activeJournalId, boot?.activeTenant?.id]);

  if (!boot || !boot.activeTenant) return null;

  const activeTenantId = boot.activeTenant.id;

  const ask = async (text: string) => {
    const trimmed = text.trim();
    if (trimmed.length < 3) return;

    setQuestion(trimmed);
    setLoading(true);
    setError(false);
    setAnswer(null);
    try {
      const result = await api.askPolicy({
        tenantId: activeTenantId,
        journalId: journalId || undefined,
        question: trimmed,
      });
      setAnswer(result);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void ask(question);
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="eyebrow">{t('nav.assistant')}</div>
          <h2>{t('assistant.title')}</h2>
          <p className="page-subtitle">{t('assistant.subtitle')}</p>
        </div>
      </div>

      <section className="card assistant-card">
        <div className="assistant-toolbar">
          <label className="field assistant-scope">
            <span>{t('assistant.journal')}</span>
            <select
              value={journalId}
              onChange={(event) => {
                setJournalId(event.target.value);
                setAnswer(null);
              }}
            >
              <option value="">{t('assistant.allJournals')}</option>
              {boot.journals.map((journal) => (
                <option key={journal.id} value={journal.id}>
                  {journal.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <form className="ask-form" onSubmit={onSubmit}>
          <textarea
            rows={3}
            maxLength={500}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder={t('assistant.placeholder')}
          />
          <div className="ask-actions">
            <span className="muted">{question.length}/500</span>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading || question.trim().length < 3}
            >
              {loading ? t('assistant.asking') : t('assistant.ask')}
            </button>
          </div>
        </form>

        <div className="suggestion-row">
          <span className="suggestion-label">{t('assistant.suggestions')}</span>
          {SUGGESTIONS.map((key) => (
            <button
              key={key}
              type="button"
              className="suggestion-chip"
              disabled={loading}
              onClick={() => void ask(t(key))}
            >
              {t(key)}
            </button>
          ))}
        </div>

        {error && (
          <div className="state-card state-card-inline">
            <Icon name="inbox" size={26} />
            <p>{t('assistant.error')}</p>
            <button type="button" className="btn btn-outline" onClick={() => void ask(question)}>
              {t('common.retry')}
            </button>
          </div>
        )}

        {loading && (
          <div className="state-card state-card-inline">
            <span className="spinner" />
            <p>{t('assistant.asking')}</p>
          </div>
        )}

        {!loading && !error && !answer && (
          <div className="state-card state-card-inline assistant-empty">
            <Icon name="sparkles" size={26} />
            <p>{t('assistant.empty')}</p>
          </div>
        )}

        {answer && (
          <div className="answer-block">
            <div className="answer-meta">
              <span className={`method-badge method-${answer.retrieval}`}>
                {answer.retrieval === 'semantic'
                  ? t('assistant.retrievalSemantic')
                  : t('assistant.retrievalLexical')}
              </span>
              <span className={`mode-badge mode-${answer.mode}`}>
                {answer.mode === 'generated'
                  ? t('assistant.modeGenerated')
                  : t('assistant.modeExtractive')}
              </span>
            </div>

            {answer.mode === 'generated' && answer.answer ? (
              <p className="answer-text">{answer.answer}</p>
            ) : answer.citations.length > 0 ? (
              <>
                <p className="assistant-note">{t('assistant.extractiveNote')}</p>
                <div className="extractive-list">
                  {answer.citations.map((citation, index) => (
                    <div key={citation.id} className="extractive-item">
                      <span className="citation-index">[{index + 1}]</span>
                      <p>{citation.content}</p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="assistant-note">{t('assistant.noResults')}</p>
            )}

            {answer.citations.length > 0 && (
              <div className="sources">
                <h4>{t('assistant.sources')}</h4>
                <ol className="source-list">
                  {answer.citations.map((citation, index) => (
                    <li key={citation.id}>
                      <span className="citation-index">[{index + 1}]</span>
                      <div>
                        <strong>{citation.title}</strong>
                        <span>
                          {citation.section} · {citation.journalName ?? '—'} ·{' '}
                          {Math.round(citation.score * 100)}%
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <p className="assistant-disclaimer">{t('assistant.disclaimer')}</p>
          </div>
        )}
      </section>
    </div>
  );
}
