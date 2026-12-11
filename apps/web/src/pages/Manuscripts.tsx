import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ManuscriptStatus, ManuscriptSummary } from '@vertex/shared';
import { MANUSCRIPT_STATUSES } from '@vertex/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Icon } from '../components/Icon';
import { StatusPill } from '../components/StatusPill';
import { formatDate } from '../lib/format';

type StatusFilter = 'all' | ManuscriptStatus;

const TABS: StatusFilter[] = ['all', ...MANUSCRIPT_STATUSES];

export function Manuscripts() {
  const { boot, activeJournalId } = useAuth();
  const { t, locale } = useI18n();
  const [status, setStatus] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [items, setItems] = useState<ManuscriptSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const tenantId = boot?.activeTenant?.id ?? '';
  const activeJournal = useMemo(
    () => boot?.journals.find((journal) => journal.id === activeJournalId) ?? null,
    [boot, activeJournalId],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    setItems(null);
    setError(false);
    api
      .manuscripts({
        tenantId,
        journalId: activeJournalId ?? undefined,
        status: status === 'all' ? undefined : status,
        q: debounced || undefined,
      })
      .then((result) => {
        if (!cancelled) setItems(result.manuscripts);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [tenantId, activeJournalId, status, debounced, reloadKey]);

  if (!boot) return null;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="eyebrow">{activeJournal ? activeJournal.name : t('nav.allJournals')}</div>
          <h2>{t('ms.title')}</h2>
          <p className="page-subtitle">{t('ms.subtitle')}</p>
        </div>
        <div className="page-actions">
          <span className="mono muted">{items ? `${items.length} ${t('ms.count')}` : '—'}</span>
          {boot.role === 'author' && (
            <Link to="/manuscripts/new" className="btn btn-primary btn-sm">
              <Icon name="plus" size={15} />
              {t('ms.new')}
            </Link>
          )}
        </div>
      </div>

      <section className="card table-card">
        <div className="table-toolbar">
          <div className="tabs" role="tablist">
            {TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={status === tab}
                className={`tab${status === tab ? ' active' : ''}`}
                onClick={() => setStatus(tab)}
              >
                {tab === 'all' ? t('ms.filter.all') : t(`status.${tab}`)}
              </button>
            ))}
          </div>

          <label className="search-box">
            <Icon name="search" size={16} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('ms.search')}
            />
          </label>
        </div>

        {error ? (
          <div className="state-card state-card-inline">
            <Icon name="inbox" size={26} />
            <p>{t('common.error')}</p>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              {t('common.retry')}
            </button>
          </div>
        ) : !items ? (
          <div className="state-card state-card-inline">
            <span className="spinner" />
            <p>{t('common.loading')}</p>
          </div>
        ) : items.length === 0 ? (
          <div className="state-card state-card-inline">
            <Icon name="inbox" size={26} />
            <p className="state-title">{t('ms.empty')}</p>
            <p className="muted">{t('ms.emptyHint')}</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('ms.col.manuscript')}</th>
                  <th>{t('ms.col.journal')}</th>
                  <th>{t('ms.col.author')}</th>
                  <th>{t('ms.col.status')}</th>
                  <th>{t('ms.col.reviews')}</th>
                  <th>{t('ms.col.updated')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((manuscript) => {
                  const progress =
                    manuscript.reviewCount > 0
                      ? Math.round((manuscript.reviewsCompleted / manuscript.reviewCount) * 100)
                      : 0;
                  return (
                    <tr key={manuscript.id}>
                      <td className="cell-main">
                        <Link to={`/manuscripts/${manuscript.id}`} className="ms-title">
                          {manuscript.title}
                        </Link>
                        <div className="ms-sub">
                          <span className="mono">{manuscript.code}</span>
                          <span className="sep">·</span>
                          <span>{t(`type.${manuscript.articleType}`)}</span>
                        </div>
                      </td>
                      <td className="muted">{manuscript.journalName}</td>
                      <td>{manuscript.authorName}</td>
                      <td>
                        <StatusPill status={manuscript.status} />
                      </td>
                      <td>
                        <div className="review-progress">
                          <span className="review-count">
                            {manuscript.reviewsCompleted}/{manuscript.reviewCount}
                          </span>
                          <span className="review-bar">
                            <i style={{ width: `${progress}%` }} />
                          </span>
                        </div>
                      </td>
                      <td className="muted nowrap">{formatDate(manuscript.updatedAt, locale)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
