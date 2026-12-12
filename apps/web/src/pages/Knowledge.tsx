import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import type { RagAskResponse, RagDocumentSummary } from '@vertex/shared';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Icon } from '../components/Icon';
import { formatDate } from '../lib/format';

const SUGGESTIONS = ['knowledge.q1', 'knowledge.q2', 'knowledge.q3'];

export function Knowledge() {
  const { boot, activeJournalId } = useAuth();
  const { t, locale } = useI18n();

  const [journalId, setJournalId] = useState(activeJournalId ?? '');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<RagAskResponse | null>(null);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState(false);

  const [documents, setDocuments] = useState<RagDocumentSummary[] | null>(null);
  const [documentsError, setDocumentsError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failedFiles, setFailedFiles] = useState<Array<{ name: string; reason: string }>>([]);
  const [ingesting, setIngesting] = useState(false);
  const [ingestError, setIngestError] = useState(false);
  const [ingestedChunks, setIngestedChunks] = useState<number | null>(null);

  const isEditor =
    boot?.role === 'editor' || boot?.role === 'owner' || boot?.role === 'platform_admin';
  const tenantId = boot?.activeTenant?.id ?? '';

  useEffect(() => {
    setJournalId(activeJournalId ?? '');
    setAnswer(null);
  }, [activeJournalId, boot?.activeTenant?.id]);

  useEffect(() => {
    if (!isEditor || !tenantId) return;
    let cancelled = false;
    setDocuments(null);
    setDocumentsError(false);
    api
      .ragDocuments({ tenantId, journalId: journalId || undefined })
      .then((result) => {
        if (!cancelled) setDocuments(result.documents);
      })
      .catch(() => {
        if (!cancelled) {
          setDocuments([]);
          setDocumentsError(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isEditor, tenantId, journalId, reloadKey]);

  if (!boot || !boot.activeTenant) return null;

  const ask = async (value: string) => {
    const trimmed = value.trim();
    if (trimmed.length < 3) return;

    setQuestion(trimmed);
    setAsking(true);
    setAskError(false);
    setAnswer(null);

    let lastError: unknown = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const result = await api.ragAsk({
          tenantId,
          journalId: journalId || null,
          question: trimmed,
        });
        setAnswer(result);
        setAsking(false);
        return;
      } catch (error) {
        lastError = error;
        const retryable = !(error instanceof ApiError) || error.status >= 500;
        if (attempt === 0 && retryable) {
          await new Promise((resolve) => setTimeout(resolve, 800));
          continue;
        }
        break;
      }
    }

    console.error('knowledge ask failed', lastError);
    setAskError(true);
    setAsking(false);
  };

  const onAskSubmit = (event: FormEvent) => {
    event.preventDefault();
    void ask(question);
  };

  const onFilesChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    const valid = selected.filter(
      (file) => file.name.toLowerCase().endsWith('.pdf') && file.size <= 20 * 1024 * 1024,
    );
    setFiles(valid);
    setFileError(selected.length > valid.length ? t('knowledge.fileRejected') : null);
    setIngestError(false);
  };

  const onIngest = async (event: FormEvent) => {
    event.preventDefault();
    if (ingesting) return;
    if (files.length === 0 && !text.trim()) {
      setIngestError(true);
      return;
    }

    setIngesting(true);
    setIngestError(false);
    setIngestedChunks(null);
    setFailedFiles([]);
    try {
      if (files.length > 0) {
        let chunks = 0;
        const failed: Array<{ name: string; reason: string }> = [];
        for (let index = 0; index < files.length; index += 1) {
          setProgress({ done: index, total: files.length });
          try {
            const result = await api.uploadRagDocument({
              tenantId,
              journalId: journalId || null,
              title: files.length === 1 ? title.trim() || undefined : undefined,
              file: files[index],
            });
            chunks += result.chunks;
          } catch (error) {
            failed.push({
              name: files[index].name,
              reason: error instanceof Error ? error.message : 'unknown_error',
            });
          }
        }
        setProgress({ done: files.length, total: files.length });
        setIngestedChunks(chunks);
        setFailedFiles(failed);
        setFiles([]);
        setTitle('');
        setText('');
        setReloadKey((key) => key + 1);
      } else {
        const result = await api.createRagDocument({
          tenantId,
          journalId: journalId || null,
          title: title.trim() || undefined,
          text,
          sourceType: 'text',
        });
        setTitle('');
        setText('');
        setIngestedChunks(result.chunks);
        setReloadKey((key) => key + 1);
      }
    } catch {
      setIngestError(true);
    } finally {
      setIngesting(false);
      setProgress(null);
    }
  };

  const remove = async (document: RagDocumentSummary) => {
    if (!window.confirm(t('knowledge.deleteConfirm'))) return;
    try {
      await api.deleteRagDocument(document.id, tenantId);
      setReloadKey((key) => key + 1);
    } catch {
      setDocumentsError(true);
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="eyebrow">{t('nav.knowledge')}</div>
          <h2>{t('knowledge.title')}</h2>
          <p className="page-subtitle">{t('knowledge.subtitle')}</p>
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

        <form className="ask-form" onSubmit={onAskSubmit}>
          <textarea
            rows={3}
            maxLength={500}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder={t('knowledge.placeholder')}
          />
          <div className="ask-actions">
            <span className="muted">{question.length}/500</span>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={asking || question.trim().length < 3}
            >
              {asking ? t('knowledge.asking') : t('knowledge.ask')}
            </button>
          </div>
        </form>

        <div className="suggestion-row">
          <span className="suggestion-label">{t('knowledge.suggestions')}</span>
          {SUGGESTIONS.map((key) => (
            <button
              key={key}
              type="button"
              className="suggestion-chip"
              disabled={asking}
              onClick={() => void ask(t(key))}
            >
              {t(key)}
            </button>
          ))}
        </div>

        {askError && (
          <div className="state-card state-card-inline">
            <Icon name="inbox" size={26} />
            <p>{t('knowledge.error')}</p>
            <button type="button" className="btn btn-outline" onClick={() => void ask(question)}>
              {t('common.retry')}
            </button>
          </div>
        )}

        {asking && (
          <div className="state-card state-card-inline">
            <span className="spinner" />
            <p>{t('knowledge.asking')}</p>
          </div>
        )}

        {!asking && !askError && !answer && (
          <div className="state-card state-card-inline assistant-empty">
            <Icon name="sparkles" size={26} />
            <p>{t('knowledge.empty')}</p>
          </div>
        )}

        {answer && (
          <div className="answer-block">
            <div className="answer-meta">
              <span className={`method-badge method-${answer.retrieval === 'lexical' ? 'lexical' : 'semantic'}`}>
                {answer.retrieval === 'hybrid'
                  ? t('knowledge.retrievalHybrid')
                  : answer.retrieval === 'semantic'
                    ? t('assistant.retrievalSemantic')
                    : t('assistant.retrievalLexical')}
              </span>
              <span className={`mode-badge mode-${answer.mode}`}>
                {answer.mode === 'generated'
                  ? t('knowledge.modeGenerated')
                  : t('knowledge.modeExtractive')}
              </span>
            </div>

            {answer.mode === 'generated' && answer.answer ? (
              <p className="answer-text">{answer.answer}</p>
            ) : answer.citations.length > 0 ? (
              <>
                <p className="assistant-note">{t('knowledge.extractiveNote')}</p>
                <div className="extractive-list">
                  {answer.citations.map((citation, index) => (
                    <div key={citation.chunkId} className="extractive-item">
                      <span className="citation-index">[{index + 1}]</span>
                      <p>{citation.content}</p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="assistant-note">{t('knowledge.noResults')}</p>
            )}

            {answer.citations.length > 0 && (
              <div className="sources">
                <h4>{t('knowledge.sources')}</h4>
                <ol className="source-list">
                  {answer.citations.map((citation, index) => (
                    <li key={citation.chunkId}>
                      <span className="citation-index">[{index + 1}]</span>
                      <div>
                        <strong>{citation.title}</strong>
                        <span>
                          {citation.section ?? '—'}
                          {citation.pageStart
                            ? ` · ${t('knowledge.pageLabel', { n: citation.pageStart })}`
                            : ''}
                          {' · '}
                          {Math.round(citation.score * 100)}%
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <p className="assistant-disclaimer">{t('knowledge.disclaimer')}</p>
          </div>
        )}
      </section>

      {isEditor && (
        <>
          <section className="card form-card">
            <header className="card-head">
              <div>
                <h3>{t('knowledge.ingestTitle')}</h3>
                <p>{t('knowledge.ingestHint')}</p>
              </div>
            </header>

            <form className="form-grid" onSubmit={onIngest}>
              <label className="field">
                <span>{t('knowledge.choosePdf')}</span>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  multiple
                  onChange={onFilesChange}
                />
                <small>{t('knowledge.pdfHint')}</small>
              </label>

              {files.length > 0 && (
                <ul className="ingest-file-list">
                  {files.map((file) => (
                    <li key={`${file.name}-${file.size}`}>
                      <Icon name="file" size={14} />
                      <span className="ingest-file-name">{file.name}</span>
                      <span className="muted">{Math.round(file.size / 1024)} KB</span>
                    </li>
                  ))}
                </ul>
              )}
              {fileError && <p className="form-error">{fileError}</p>}

              <label className="field">
                <span>{t('knowledge.docTitle')}</span>
                <input
                  type="text"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={300}
                />
                <small>{t('knowledge.docTitleHint')}</small>
              </label>

              <label className="field">
                <span>{t('knowledge.docText')}</span>
                <textarea
                  rows={8}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  maxLength={200000}
                />
                <small>{t('knowledge.docTextHint')}</small>
              </label>

              {ingesting && progress && (
                <p className="muted">
                  {t('knowledge.uploading', { done: progress.done, total: progress.total })}
                </p>
              )}

              {ingestError && <p className="form-error">{t('knowledge.ingestError')}</p>}
              {ingestedChunks !== null && (
                <p className="form-success">{t('knowledge.ingestSuccess', { n: ingestedChunks })}</p>
              )}
              {failedFiles.length > 0 && (
                <>
                  <p className="form-error">
                    {t('knowledge.uploadFailed', {
                      n: failedFiles.length,
                      names: failedFiles.map((item) => item.name).join(', '),
                    })}
                  </p>
                  <ul className="ingest-error-list">
                    {failedFiles.map((item) => (
                      <li key={item.name}>
                        <strong>{item.name}</strong>
                        <span>{item.reason}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              <div className="form-actions">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={ingesting || (files.length === 0 && !text.trim())}
                >
                  {ingesting ? t('knowledge.ingesting') : t('knowledge.ingest')}
                </button>
              </div>
            </form>
          </section>

          <section className="card table-card">
            <header className="card-head">
              <div>
                <h3>{t('knowledge.documents')}</h3>
                <p>{t('knowledge.documentsHint')}</p>
              </div>
              <span className="card-meta">
                {documents ? `${documents.length} ${t('knowledge.count')}` : '—'}
              </span>
            </header>

            {documentsError ? (
              <div className="empty-inline">{t('common.error')}</div>
            ) : !documents ? (
              <div className="empty-inline">{t('common.loading')}</div>
            ) : documents.length === 0 ? (
              <div className="empty-inline">{t('knowledge.noDocuments')}</div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{t('knowledge.colTitle')}</th>
                      <th>{t('knowledge.colStatus')}</th>
                      <th>{t('knowledge.colChunks')}</th>
                      <th>{t('knowledge.colUpdated')}</th>
                      <th>{t('knowledge.colActions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {documents.map((document) => (
                      <tr key={document.id}>
                        <td className="cell-main">
                          <strong>{document.title}</strong>
                          {document.sourceUri && <div className="ms-sub">{document.sourceUri}</div>}
                        </td>
                        <td>
                          <span
                            className={`pill pill-review-${
                              document.status === 'ready'
                                ? 'completed'
                                : document.status === 'failed'
                                  ? 'declined'
                                  : 'invited'
                            }`}
                          >
                            {t(`knowledge.status.${document.status}`)}
                          </span>
                        </td>
                        <td>{document.chunkCount}</td>
                        <td className="muted nowrap">
                          {formatDate(document.updatedAt, locale)}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => void remove(document)}
                          >
                            {t('knowledge.delete')}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
