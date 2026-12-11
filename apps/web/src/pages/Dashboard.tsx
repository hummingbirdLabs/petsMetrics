import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DashboardData, ManuscriptStatus } from '@vertex/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { StatusPill } from '../components/StatusPill';
import { formatDate, initials } from '../lib/format';

const PIPELINE: ManuscriptStatus[] = [
  'submitted',
  'under_review',
  'reviews_complete',
  'revision_requested',
  'accepted',
  'published',
];

interface Kpi {
  label: string;
  hint: string;
  value: string;
  icon: IconName;
  tone: string;
}

export function Dashboard() {
  const { boot, activeJournalId } = useAuth();
  const { t, locale } = useI18n();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const tenantId = boot?.activeTenant?.id ?? '';

  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    setData(null);
    setError(false);
    api
      .dashboard({ tenantId, journalId: activeJournalId ?? undefined })
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [tenantId, activeJournalId, reloadKey]);

  if (!boot) return null;

  const separator = locale === 'zh' ? '，' : ', ';
  const scopeLabel =
    data?.scope === 'author'
      ? t('dash.scope.author')
      : data?.scope === 'reviewer'
        ? t('dash.scope.reviewer')
        : t('dash.eyebrow');

  const kpis: Kpi[] = [
    {
      label: t('dash.kpi.total'),
      hint: t('dash.kpi.totalHint'),
      value: data ? String(data.total) : '—',
      icon: 'layers',
      tone: 'navy',
    },
    {
      label: t('dash.kpi.inReview'),
      hint: t('dash.kpi.inReviewHint'),
      value: data ? String(data.inReview) : '—',
      icon: 'clock',
      tone: 'amber',
    },
    {
      label: t('dash.kpi.accepted'),
      hint: t('dash.kpi.acceptedHint'),
      value: data ? String(data.accepted) : '—',
      icon: 'check',
      tone: 'green',
    },
    {
      label: t('dash.kpi.turnaround'),
      hint: t('dash.kpi.turnaroundHint'),
      value:
        data?.avgTurnaroundDays != null
          ? `${data.avgTurnaroundDays} ${t('dash.kpi.days')}`
          : '—',
      icon: 'chart',
      tone: 'gold',
    },
  ];

  const pipelineCounts = PIPELINE.map((status) => ({
    status,
    count: data?.counts[status] ?? 0,
  }));
  const pipelineTotal = pipelineCounts.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="eyebrow">{scopeLabel}</div>
          <h2>
            {t('dash.welcome')}
            {separator}
            {boot.user.name.split(' ')[0]}
          </h2>
          <p className="page-subtitle">{t('dash.subtitle')}</p>
        </div>
      </div>

      {error ? (
        <div className="state-card">
          <Icon name="inbox" size={28} />
          <p>{t('common.error')}</p>
          <button type="button" className="btn btn-outline" onClick={() => setReloadKey((key) => key + 1)}>
            {t('common.retry')}
          </button>
        </div>
      ) : !data ? (
        <div className="state-card">
          <span className="spinner" />
          <p>{t('common.loading')}</p>
        </div>
      ) : (
        <>
          <section className="kpi-grid">
            {kpis.map((kpi) => (
              <article key={kpi.label} className="kpi-card">
                <div className={`kpi-icon tone-${kpi.tone}`}>
                  <Icon name={kpi.icon} size={20} />
                </div>
                <div className="kpi-body">
                  <span className="kpi-label">{kpi.label}</span>
                  <span className="kpi-value">{kpi.value}</span>
                  <span className="kpi-hint">{kpi.hint}</span>
                </div>
              </article>
            ))}
          </section>

          <div className="dash-grid">
            <div className="dash-main">
              <section className="card">
                <header className="card-head">
                  <div>
                    <h3>{t('dash.pipeline')}</h3>
                    <p>{t('dash.pipelineHint')}</p>
                  </div>
                  <span className="card-meta">
                    {data.total} {t('ms.count')}
                  </span>
                </header>

                <div className="pipeline-bar" role="img" aria-label={t('dash.pipeline')}>
                  {pipelineTotal === 0 ? (
                    <div className="pipeline-empty" />
                  ) : (
                    pipelineCounts
                      .filter((item) => item.count > 0)
                      .map((item) => (
                        <div
                          key={item.status}
                          className={`pipeline-segment seg-${item.status}`}
                          style={{ width: `${(item.count / pipelineTotal) * 100}%` }}
                          title={`${t(`status.${item.status}`)} · ${item.count}`}
                        />
                      ))
                  )}
                </div>

                <ul className="pipeline-legend">
                  {pipelineCounts.map((item) => (
                    <li key={item.status}>
                      <span className={`legend-dot seg-${item.status}`} />
                      <span className="legend-label">{t(`status.${item.status}`)}</span>
                      <span className="legend-value">{item.count}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="card">
                <header className="card-head">
                  <div>
                    <h3>{t('dash.recent')}</h3>
                  </div>
                  <Link to="/manuscripts" className="text-link">
                    {t('dash.viewAll')}
                    <Icon name="arrowLeft" size={14} />
                  </Link>
                </header>

                {data.recent.length === 0 ? (
                  <div className="empty-inline">{t('dash.empty')}</div>
                ) : (
                  <div className="recent-list">
                    {data.recent.map((manuscript) => (
                      <Link
                        key={manuscript.id}
                        to={`/manuscripts/${manuscript.id}`}
                        className="recent-row"
                      >
                        <div className="recent-main">
                          <div className="recent-topline">
                            <span className="mono muted">{manuscript.code}</span>
                            <span className="sep">·</span>
                            <span className="muted">{manuscript.journalName}</span>
                          </div>
                          <div className="recent-title">{manuscript.title}</div>
                          <div className="recent-sub">{manuscript.authorName}</div>
                        </div>
                        <div className="recent-side">
                          <StatusPill status={manuscript.status} />
                          <span className="recent-date">
                            {formatDate(manuscript.updatedAt, locale)}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <aside className="dash-side">
              {data.scope === 'editor' && data.reviewers.length > 0 && (
                <section className="card">
                  <header className="card-head">
                    <div>
                      <h3>{t('dash.workload')}</h3>
                      <p>{t('dash.workloadHint')}</p>
                    </div>
                  </header>
                  <ul className="workload-list">
                    {data.reviewers.map((reviewer) => (
                      <li key={reviewer.id}>
                        <div className="avatar avatar-sm">{initials(reviewer.name)}</div>
                        <div className="workload-info">
                          <strong>{reviewer.name}</strong>
                          <span>{reviewer.affiliation ?? '—'}</span>
                        </div>
                        <span className="workload-count">
                          {reviewer.active} {t('dash.activeReviews')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="card">
                <header className="card-head">
                  <div>
                    <h3>{t('dash.activity')}</h3>
                  </div>
                </header>
                {data.activity.length === 0 ? (
                  <div className="empty-inline">{t('dash.empty')}</div>
                ) : (
                  <ul className="activity-list">
                    {data.activity.map((activity) => (
                      <li key={activity.id}>
                        <span className={`activity-dot dot-${activity.type}`} />
                        <div className="activity-body">
                          <p>{activity.message}</p>
                          <span>
                            {activity.manuscriptCode ? `${activity.manuscriptCode} · ` : ''}
                            {formatDate(activity.createdAt, locale)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
