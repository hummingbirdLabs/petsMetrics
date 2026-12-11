import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Icon } from '../components/Icon';

const ARTICLE_TYPES = ['research', 'review', 'letter', 'data'] as const;

export function NewSubmission() {
  const { boot, activeJournalId } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  const [journalId, setJournalId] = useState(activeJournalId ?? boot?.journals[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [abstract, setAbstract] = useState('');
  const [keywords, setKeywords] = useState('');
  const [articleType, setArticleType] = useState<string>('research');
  const [coverLetter, setCoverLetter] = useState('');
  const [fullText, setFullText] = useState('');
  const [fileName, setFileName] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(false);

  if (!boot) return null;

  if (boot.role !== 'author') {
    return (
      <div className="page">
        <Link to="/manuscripts" className="back-link">
          <Icon name="arrowLeft" size={15} />
          {t('md.back')}
        </Link>
        <div className="state-card">
          <Icon name="inbox" size={28} />
          <p className="state-title">{t('new.authorOnly')}</p>
        </div>
      </div>
    );
  }

  const onFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setExtracting(true);
    setExtractError(null);
    setFullText('');

    try {
      if (file.name.toLowerCase().endsWith('.pdf')) {
        const pdfjsLib = await import('pdfjs-dist');
        const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

        const data = new Uint8Array(await file.arrayBuffer());
        const loadingTask = pdfjsLib.getDocument({ data });
        const pdf = await loadingTask.promise;
        const pages: string[] = [];

        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          const page = await pdf.getPage(pageNumber);
          const content = await page.getTextContent();
          const text = content.items
            .map((item) => ('str' in item ? item.str : ''))
            .join(' ')
            .trim();
          if (text) pages.push(`[[PAGE:${pageNumber}]]\n${text}`);
        }

        await loadingTask.destroy();
        const extracted = pages.join('\n\n').trim();
        if (!extracted) {
          setExtractError(t('new.pdfEmpty'));
        } else if (extracted.length > 200_000) {
          setExtractError(t('new.fullTextTooLong'));
        } else {
          setFullText(extracted);
        }
      } else if (/\.(txt|md|markdown)$/i.test(file.name)) {
        const extracted = (await file.text()).trim();
        if (!extracted) {
          setExtractError(t('new.pdfEmpty'));
        } else if (extracted.length > 200_000) {
          setExtractError(t('new.fullTextTooLong'));
        } else {
          setFullText(extracted);
        }
      } else {
        setExtractError(t('new.unsupportedFile'));
      }
    } catch (extractFailure) {
      console.error(extractFailure);
      setExtractError(t('new.extractError'));
    } finally {
      setExtracting(false);
    }
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!boot.activeTenant || !journalId) return;

    setSubmitting(true);
    setError(false);
    try {
      const result = await api.createManuscript({
        tenantId: boot.activeTenant.id,
        journalId,
        title,
        abstract,
        keywords,
        articleType,
        coverLetter,
        fullText: fullText.trim() || undefined,
      });
      navigate(`/manuscripts/${result.id}`);
    } catch {
      setError(true);
      setSubmitting(false);
    }
  };

  return (
    <div className="page">
      <Link to="/manuscripts" className="back-link">
        <Icon name="arrowLeft" size={15} />
        {t('md.back')}
      </Link>

      <div className="page-head">
        <div>
          <div className="eyebrow">{t('nav.manuscripts')}</div>
          <h2>{t('new.title')}</h2>
          <p className="page-subtitle">{t('new.subtitle')}</p>
        </div>
      </div>

      <section className="card form-card">
        <form className="form-grid" onSubmit={onSubmit}>
          <div className="form-row">
            <label className="field">
              <span>{t('new.journal')}</span>
              <select value={journalId} onChange={(event) => setJournalId(event.target.value)} required>
                {boot.journals.map((journal) => (
                  <option key={journal.id} value={journal.id}>
                    {journal.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>{t('new.articleType')}</span>
              <select value={articleType} onChange={(event) => setArticleType(event.target.value)}>
                {ARTICLE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`type.${type}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="field">
            <span>{t('new.articleTitle')}</span>
            <input
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              minLength={5}
              maxLength={300}
              required
            />
          </label>

          <label className="field">
            <span>{t('new.abstract')}</span>
            <textarea
              value={abstract}
              onChange={(event) => setAbstract(event.target.value)}
              rows={8}
              minLength={20}
              maxLength={10000}
              required
            />
          </label>

          <label className="field">
            <span>{t('new.keywords')}</span>
            <input
              type="text"
              value={keywords}
              onChange={(event) => setKeywords(event.target.value)}
              placeholder={t('new.keywordsHint')}
            />
            <small>{t('new.keywordsHint')}</small>
          </label>

          <label className="field">
            <span>{t('new.coverLetter')}</span>
            <textarea
              value={coverLetter}
              onChange={(event) => setCoverLetter(event.target.value)}
              rows={5}
              maxLength={5000}
            />
          </label>

          <label className="field">
            <span>{t('new.fullText')}</span>
            <input
              type="file"
              accept=".pdf,.txt,.md,.markdown"
              onChange={(event) => void onFileChange(event)}
            />
            <small>{t('new.fullTextHint')}</small>
          </label>

          {fileName && <p className="muted">{t('new.fileSelected', { name: fileName })}</p>}
          {extracting && <p className="muted">{t('new.extracting')}</p>}
          {extractError && <p className="form-error">{extractError}</p>}

          {fullText && !extracting && (
            <>
              <p className="muted">{t('new.fullTextReady', { n: fullText.length })}</p>
              <label className="field">
                <span>{t('new.fullTextPreview')}</span>
                <textarea
                  rows={10}
                  value={fullText}
                  onChange={(event) => setFullText(event.target.value)}
                  maxLength={200000}
                />
              </label>
            </>
          )}

          {error && <p className="form-error">{t('new.error')}</p>}

          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={submitting || extracting}>
              {submitting ? t('new.submitting') : t('new.submit')}
            </button>
            <Link to="/manuscripts" className="btn btn-outline">
              {t('new.cancel')}
            </Link>
          </div>
        </form>
      </section>
    </div>
  );
}
