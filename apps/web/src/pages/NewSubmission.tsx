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
  const [fileName, setFileName] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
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

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setPdfFile(null);
    setFileError(null);

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setFileError(t('new.unsupportedFile'));
      return;
    }
    if (file.size === 0) {
      setFileError(t('new.pdfRequired'));
      return;
    }

    setPdfFile(file);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!boot.activeTenant || !journalId) return;

    if (!pdfFile) {
      setFileError(t('new.pdfRequired'));
      return;
    }

    setSubmitting(true);
    setError(false);
    try {
      const form = new FormData();
      form.append('tenantId', boot.activeTenant.id);
      form.append('journalId', journalId);
      form.append('title', title);
      form.append('abstract', abstract);
      form.append('keywords', keywords);
      form.append('articleType', articleType);
      form.append('coverLetter', coverLetter);
      form.append('file', pdfFile, pdfFile.name);

      const result = await api.createManuscript(form);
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
              accept=".pdf,application/pdf"
              required
              onChange={onFileChange}
            />
            <small>{t('new.fullTextHint')}</small>
          </label>

          {fileName && <p className="muted">{t('new.fileSelected', { name: fileName })}</p>}
          {fileError && <p className="form-error">{fileError}</p>}
          {error && <p className="form-error">{t('new.error')}</p>}

          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={submitting}>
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
