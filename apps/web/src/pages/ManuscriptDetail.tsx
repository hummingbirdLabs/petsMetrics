import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import type {
  AuthorAskResponse,
  AuthorAskSource,
  EditorialAgentResponse,
  ManuscriptDetailResponse,
  PrecheckResponse,
  ReferenceCheckReport,
  ReviewerOption,
  ReviewerRecommendationResponse,
  ReviewTaskResponse,
} from '@vertex/shared';
import { api, apiUrl, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Icon } from '../components/Icon';
import { StatusPill } from '../components/StatusPill';
import { formatDate, initials } from '../lib/format';

const RECOMMENDATION_OPTIONS = ['accept', 'minor_revision', 'major_revision', 'reject'] as const;
const AGENT_SUGGESTIONS = ['agent.q1', 'agent.q2', 'agent.q3', 'agent.q4'];
const AUTHOR_ASK_SUGGESTIONS = ['authorAsk.q1', 'authorAsk.q2', 'authorAsk.q3', 'authorAsk.q4'];

interface AuthorAskTurnView {
  question: string;
  response: AuthorAskResponse;
}
const AGENT_TOOL_LABELS: Record<string, string> = {
  'manuscript.read': 'agent.tool.manuscript',
  'reviews.read': 'agent.tool.reviews',
  'policy.search': 'agent.tool.policy',
  'knowledge.search': 'agent.tool.knowledge',
  'reviewers.recommend': 'agent.tool.reviewers',
};

export function ManuscriptDetail() {
  const { id } = useParams<{ id: string }>();
  const { boot } = useAuth();
  const { t, locale } = useI18n();
  const [data, setData] = useState<ManuscriptDetailResponse | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [decisionDraft, setDecisionDraft] = useState<{
    letter: string;
    decision?: string;
  } | null>(null);

  const refresh = () => setReloadKey((key) => key + 1);

  useEffect(() => {
    setData(null);
    setErrorStatus(null);
    setDecisionDraft(null);
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    api
      .manuscript(id)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((error) => {
        if (!cancelled) setErrorStatus(error instanceof ApiError ? error.status : 500);
      });
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  if (errorStatus) {
    return (
      <div className="page">
        <Link to="/manuscripts" className="back-link">
          <Icon name="arrowLeft" size={15} />
          {t('md.back')}
        </Link>
        <div className="state-card">
          <Icon name="inbox" size={28} />
          <p className="state-title">
            {errorStatus === 403 ? t('md.forbidden') : t('md.notFound')}
          </p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page">
        <Link to="/manuscripts" className="back-link">
          <Icon name="arrowLeft" size={15} />
          {t('md.back')}
        </Link>
        <div className="state-card">
          <span className="spinner" />
          <p>{t('md.loading')}</p>
        </div>
      </div>
    );
  }

  const { manuscript, reviews, decisions, activities, hasFullText, file, permissions } = data;
  const volumeIssue = [manuscript.volume, manuscript.issue].filter(Boolean).join(' / ');
  const tenantId = boot?.activeTenant?.id ?? '';
  const { myReviewId, myReviewStatus } = permissions;
  const canInvite =
    permissions.canInviteReviewers &&
    (manuscript.status === 'submitted' || manuscript.status === 'under_review');
  const canDecide =
    permissions.canDecide &&
    ['submitted', 'under_review', 'reviews_complete', 'revision_requested'].includes(
      manuscript.status,
    );
  const showReviewTask =
    Boolean(myReviewId) && (myReviewStatus === 'invited' || myReviewStatus === 'accepted');

  return (
    <div className="page">
      <Link to="/manuscripts" className="back-link">
        <Icon name="arrowLeft" size={15} />
        {t('md.back')}
      </Link>

      <header className="detail-head">
        <div className="detail-meta">
          <span className="mono">{manuscript.code}</span>
          <span className="sep">·</span>
          <span>{manuscript.journalName}</span>
          <span className="sep">·</span>
          <span>{t(`type.${manuscript.articleType}`)}</span>
        </div>
        <h2 className="detail-title">{manuscript.title}</h2>
        <div className="detail-byline">
          <span>{manuscript.authorName}</span>
          {manuscript.authorAffiliation && (
            <>
              <span className="sep">·</span>
              <span className="muted">{manuscript.authorAffiliation}</span>
            </>
          )}
        </div>
        <div className="detail-status-row">
          <StatusPill status={manuscript.status} />
          <span className="muted">
            {t('md.submitted')} {formatDate(manuscript.submittedAt, locale)}
          </span>
          {file && (
            <a
              className="btn btn-outline btn-sm"
              href={apiUrl(`/api/manuscripts/${manuscript.id}/file`)}
              target="_blank"
              rel="noreferrer"
            >
              <Icon name="file" size={15} />
              {t('md.downloadPdf')}
            </a>
          )}
          <Link className="btn btn-outline btn-sm" to={`/agent?manuscriptId=${manuscript.id}`}>
            <Icon name="sparkles" size={15} />
            {t('md.openAgent')}
          </Link>
        </div>
      </header>

      <div className="detail-grid">
        <div className="detail-main">
          {showReviewTask && myReviewId && myReviewStatus && (
            <ReviewerTaskPanel
              reviewId={myReviewId}
              status={myReviewStatus}
              manuscriptId={manuscript.id}
              hasFullText={hasFullText}
              onDone={refresh}
            />
          )}

          {file && (
            <ParsePanel
              manuscriptId={manuscript.id}
              file={file}
              canParse={permissions.canParse}
              onDone={refresh}
            />
          )}

          {permissions.viewerRole === 'author' && (
            <AuthorAskPanel manuscriptId={manuscript.id} hasFullText={hasFullText} />
          )}

          {permissions.canPrecheck && (
            <PrecheckPanel manuscriptId={manuscript.id} hasFullText={hasFullText} />
          )}

          {hasFullText && <ReferenceCheckPanel manuscriptId={manuscript.id} />}

          {canInvite && tenantId && (
            <InvitePanel
              manuscriptId={manuscript.id}
              tenantId={tenantId}
              onDone={refresh}
            />
          )}

          {permissions.canDecide && (
            <EditorAgentPanel
              manuscriptId={manuscript.id}
              onUseDraft={(letter, decision) => setDecisionDraft({ letter, decision })}
            />
          )}

          {canDecide && (
            <DecisionPanel
              manuscriptId={manuscript.id}
              onDone={refresh}
              draft={decisionDraft}
            />
          )}

          <section className="card">
            <header className="card-head">
              <h3>{t('md.abstract')}</h3>
            </header>
            <p className="abstract-text">{manuscript.abstract}</p>
            {manuscript.keywords.length > 0 && (
              <div className="keyword-row">
                <span className="keyword-label">{t('md.keywords')}</span>
                {manuscript.keywords.map((keyword) => (
                  <span key={keyword} className="keyword-chip">
                    {keyword}
                  </span>
                ))}
              </div>
            )}
          </section>

          {manuscript.coverLetter && (
            <section className="card">
              <header className="card-head">
                <h3>{t('md.coverLetter')}</h3>
              </header>
              <p className="body-text">{manuscript.coverLetter}</p>
            </section>
          )}

          <section className="card">
            <header className="card-head">
              <div>
                <h3>{t('md.reviews')}</h3>
                <p>
                  {manuscript.reviewsCompleted}/{manuscript.reviewCount}
                </p>
              </div>
            </header>

            {reviews.length === 0 ? (
              <div className="empty-inline">{t('md.noReviews')}</div>
            ) : (
              <div className="review-stack">
                {reviews.map((review, index) => {
                  const displayName = review.reviewerName ?? t('md.reviewerAnon', { n: index + 1 });
                  return (
                    <article key={review.id} className="review-card">
                      <header className="review-head">
                        <div className="avatar avatar-sm">
                          {review.reviewerName ? initials(review.reviewerName) : `R${index + 1}`}
                        </div>
                        <div className="review-identity">
                          <strong>{displayName}</strong>
                          {review.reviewerAffiliation && <span>{review.reviewerAffiliation}</span>}
                        </div>
                        <div className="review-tags">
                          <span className={`pill pill-review-${review.status}`}>
                            {t(`review.status.${review.status}`)}
                          </span>
                          {review.recommendation && (
                            <span className={`rec rec-${review.recommendation}`}>
                              {t(`rec.${review.recommendation}`)}
                            </span>
                          )}
                        </div>
                      </header>

                      {review.comments && <p className="body-text">{review.comments}</p>}

                      {review.confidentialNote && (
                        <div className="confidential">
                          <span className="confidential-label">
                            {t('md.confidential')} · {t('md.reviewNote')}
                          </span>
                          <p>{review.confidentialNote}</p>
                        </div>
                      )}

                      <footer className="review-foot">
                        {review.dueDate && (
                          <span>
                            {t('md.due')} {formatDate(review.dueDate, locale)}
                          </span>
                        )}
                        {review.completedAt && (
                          <span>
                            {t('md.completed')} {formatDate(review.completedAt, locale)}
                          </span>
                        )}
                      </footer>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {decisions.length > 0 && (
            <section className="card">
              <header className="card-head">
                <h3>{t('md.decision')}</h3>
              </header>
              <div className="decision-stack">
                {decisions.map((decision) => (
                  <article key={decision.id} className="decision-card">
                    <header>
                      <span className={`rec rec-${decision.decision}`}>
                        {t(`rec.${decision.decision}`)}
                      </span>
                      <span className="muted">
                        {decision.editorName} · {formatDate(decision.createdAt, locale)}
                      </span>
                    </header>
                    {decision.letter && <p className="body-text">{decision.letter}</p>}
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className="card">
            <header className="card-head">
              <h3>{t('md.activity')}</h3>
            </header>
            {activities.length === 0 ? (
              <div className="empty-inline">{t('dash.empty')}</div>
            ) : (
              <ol className="timeline">
                {activities.map((activity) => (
                  <li key={activity.id}>
                    <span className={`activity-dot dot-${activity.type}`} />
                    <div className="timeline-body">
                      <span className="timeline-type">{t(`act.type.${activity.type}`)}</span>
                      <p>{activity.message}</p>
                      <span className="timeline-date">
                        {formatDate(activity.createdAt, locale)}
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className="detail-side">
          <section className="card">
            <header className="card-head">
              <h3>{t('md.metadata')}</h3>
            </header>
            <dl className="meta-list">
              <div>
                <dt>{t('md.type')}</dt>
                <dd>{t(`type.${manuscript.articleType}`)}</dd>
              </div>
              <div>
                <dt>{t('md.submitted')}</dt>
                <dd>{formatDate(manuscript.submittedAt, locale)}</dd>
              </div>
              <div>
                <dt>{t('md.updated')}</dt>
                <dd>{formatDate(manuscript.updatedAt, locale)}</dd>
              </div>
              {manuscript.publishedAt && (
                <div>
                  <dt>{t('md.published')}</dt>
                  <dd>{formatDate(manuscript.publishedAt, locale)}</dd>
                </div>
              )}
              {volumeIssue && (
                <div>
                  <dt>{t('md.volume')}</dt>
                  <dd>{volumeIssue}</dd>
                </div>
              )}
              {manuscript.pages && (
                <div>
                  <dt>{t('md.pages')}</dt>
                  <dd>{manuscript.pages}</dd>
                </div>
              )}
              {manuscript.doi && (
                <div>
                  <dt>{t('md.doi')}</dt>
                  <dd>
                    <a
                      className="doi-link"
                      href={`https://doi.org/${manuscript.doi}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {manuscript.doi}
                      <Icon name="externalLink" size={13} />
                    </a>
                  </dd>
                </div>
              )}
            </dl>
          </section>

          <section className="card">
            <header className="card-head">
              <h3>{t('md.author')}</h3>
            </header>
            <div className="person-row">
              <div className="avatar">{initials(manuscript.authorName)}</div>
              <div className="person-info">
                <strong>{manuscript.authorName}</strong>
                <span>{manuscript.authorAffiliation ?? '—'}</span>
              </div>
            </div>
          </section>

          <section className="card">
            <header className="card-head">
              <h3>{t('md.journal')}</h3>
            </header>
            <div className="journal-info">
              <div className="journal-emblem">
                <Icon name="book" size={20} />
              </div>
              <div>
                <strong>{manuscript.journalName}</strong>
                <span>{manuscript.journalField}</span>
              </div>
            </div>
            {permissions.canDecide && (
              <div className="editor-flag">
                <Icon name="sparkles" size={14} />
                {t(`role.${permissions.viewerRole}`)}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

type TaskStatus = 'invited' | 'accepted' | 'declined' | 'completed';

function InvitePanel({
  manuscriptId,
  tenantId,
  onDone,
}: {
  manuscriptId: string;
  tenantId: string;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [options, setOptions] = useState<ReviewerOption[] | null>(null);
  const [reviewerId, setReviewerId] = useState('');
  const [dueDate, setDueDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 14);
    return date.toISOString().slice(0, 10);
  });
  const [busy, setBusy] = useState(false);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [recommendation, setRecommendation] =
    useState<ReviewerRecommendationResponse | null>(null);
  const [recLoading, setRecLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    api
      .reviewers({ tenantId, manuscriptId })
      .then((result) => {
        if (cancelled) return;
        setOptions(result.reviewers);
        setReviewerId(result.reviewers[0]?.id ?? '');
      })
      .catch(() => {
        if (!cancelled) setOptions([]);
      });

    api
      .recommendations(manuscriptId)
      .then((result) => {
        if (cancelled) return;
        setRecommendation(result);
        setRecLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setRecommendation(null);
        setRecLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tenantId, manuscriptId]);

  const invite = async (targetId: string) => {
    if (!targetId) return;

    setBusy(true);
    setError(false);
    setInvitingId(targetId);
    try {
      await api.inviteReviewer(manuscriptId, { reviewerId: targetId, dueDate });
      const remaining = (options ?? []).filter((reviewer) => reviewer.id !== targetId);
      setOptions(remaining);
      if (reviewerId === targetId) setReviewerId(remaining[0]?.id ?? '');
      setRecommendation((current) =>
        current
          ? {
              ...current,
              recommendations: current.recommendations.filter((item) => item.id !== targetId),
            }
          : current,
      );
      setBusy(false);
      setInvitingId(null);
      onDone();
    } catch {
      setError(true);
      setBusy(false);
      setInvitingId(null);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void invite(reviewerId);
  };

  return (
    <section className="card action-panel">
      <header className="card-head">
        <div>
          <h3>{t('invite.title')}</h3>
          <p>{t('invite.hint')}</p>
        </div>
      </header>

      {recLoading ? (
        <div className="empty-inline">{t('rec.loading')}</div>
      ) : recommendation && recommendation.recommendations.length > 0 ? (
        <div className="rec-block">
          <div className="rec-block-head">
            <span className="rec-title">
              <Icon name="sparkles" size={14} />
              {t('rec.title')}
            </span>
            <span className={`method-badge method-${recommendation.method}`}>
              {recommendation.method === 'semantic'
                ? t('rec.methodSemantic')
                : t('rec.methodLexical')}
            </span>
          </div>
          <p className="rec-hint">
            {recommendation.method === 'semantic' ? t('rec.hintSemantic') : t('rec.hintLexical')}
          </p>

          <ul className="rec-list">
            {recommendation.recommendations.map((item) => {
              const percent = Math.round(item.score * 100);
              return (
                <li key={item.id} className="rec-item">
                  <div className="rec-main">
                    <div className="rec-name">
                      {item.name}
                      <span>{item.affiliation ?? '—'}</span>
                    </div>
                    <div className="rec-reasons">
                      {item.reasons.map((reason) => (
                        <span key={reason} className="reason-chip">
                          {reason}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rec-side">
                    <div className="rec-score">
                      <span>{percent}%</span>
                      <i>
                        <b style={{ width: `${percent}%` }} />
                      </i>
                    </div>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busy}
                      onClick={() => void invite(item.id)}
                    >
                      {invitingId === item.id ? t('invite.sending') : t('rec.invite')}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {recommendation.excluded.length > 0 && (
            <p className="rec-excluded">
              {t('rec.excluded', { n: recommendation.excluded.length })}
            </p>
          )}
        </div>
      ) : recommendation ? (
        <div className="empty-inline">{t('rec.none')}</div>
      ) : null}

      {options === null ? (
        <div className="empty-inline">{t('common.loading')}</div>
      ) : options.length === 0 ? (
        <div className="empty-inline">{t('invite.none')}</div>
      ) : (
        <form className="inline-form" onSubmit={onSubmit}>
          <label className="field">
            <span>{t('invite.reviewer')}</span>
            <select value={reviewerId} onChange={(event) => setReviewerId(event.target.value)}>
              {options.map((reviewer) => (
                <option key={reviewer.id} value={reviewer.id}>
                  {reviewer.name} · {reviewer.affiliation ?? '—'} · {reviewer.active}{' '}
                  {t('dash.activeReviews')}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>{t('invite.due')}</span>
            <input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </label>

          <div className="inline-form-action">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? t('invite.sending') : t('invite.submit')}
            </button>
          </div>
        </form>
      )}

      {error && <p className="form-error">{t('action.error')}</p>}
    </section>
  );
}

function DecisionPanel({
  manuscriptId,
  onDone,
  draft,
}: {
  manuscriptId: string;
  onDone: () => void;
  draft?: { letter: string; decision?: string } | null;
}) {
  const { t } = useI18n();
  const [decision, setDecision] = useState<string>('accept');
  const [letter, setLetter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    setDecision('accept');
    setLetter('');
  }, [manuscriptId]);

  useEffect(() => {
    if (!draft) return;
    setLetter(draft.letter);
    if (draft.decision) setDecision(draft.decision);
  }, [draft]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(false);
    try {
      await api.submitDecision(manuscriptId, { decision, letter });
      setBusy(false);
      onDone();
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  return (
    <section className="card action-panel">
      <header className="card-head">
        <div>
          <h3>{t('decision.title')}</h3>
          <p>{t('decision.hint')}</p>
        </div>
      </header>

      <form className="form-grid" onSubmit={onSubmit}>
        <label className="field">
          <span>{t('decision.type')}</span>
          <select value={decision} onChange={(event) => setDecision(event.target.value)}>
            {RECOMMENDATION_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {t(`rec.${option}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>{t('decision.letter')}</span>
          <textarea
            rows={5}
            maxLength={10000}
            value={letter}
            onChange={(event) => setLetter(event.target.value)}
          />
        </label>

        {error && <p className="form-error">{t('action.error')}</p>}

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? t('decision.submitting') : t('decision.submit')}
          </button>
        </div>
      </form>
    </section>
  );
}

function ReviewerTaskPanel({
  reviewId,
  status,
  manuscriptId,
  hasFullText,
  onDone,
}: {
  reviewId: string;
  status: TaskStatus;
  manuscriptId: string;
  hasFullText: boolean;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [recommendation, setRecommendation] = useState<string>('accept');
  const [comments, setComments] = useState('');
  const [confidential, setConfidential] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'validation' | 'server' | null>(null);
  const [aiApplied, setAiApplied] = useState(false);

  useEffect(() => {
    setRecommendation('accept');
    setComments('');
    setConfidential('');
    setError(null);
    setAiApplied(false);
  }, [reviewId]);

  const act = async (action: 'accept' | 'decline') => {
    setBusy(true);
    setError(null);
    try {
      await api.respondToReview(reviewId, { action });
      setBusy(false);
      onDone();
    } catch {
      setError('server');
      setBusy(false);
    }
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (comments.trim().length < 10) {
      setError('validation');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await api.respondToReview(reviewId, {
        action: 'submit',
        recommendation,
        comments,
        confidentialNote: confidential,
      });
      setBusy(false);
      onDone();
    } catch {
      setError('server');
      setBusy(false);
    }
  };

  if (status !== 'invited' && status !== 'accepted') return null;

  return (
    <section className="card action-panel">
      <header className="card-head">
        <div>
          <h3>{t('reviewTask.title')}</h3>
          <p>{status === 'invited' ? t('reviewTask.invited') : t('reviewTask.accepted')}</p>
        </div>
      </header>

      {status === 'invited' ? (
        <>
          <div className="action-row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void act('accept')}
            >
              {t('reviewTask.accept')}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy}
              onClick={() => void act('decline')}
            >
              {t('reviewTask.decline')}
            </button>
          </div>
          {error && <p className="form-error">{t('action.error')}</p>}
        </>
      ) : (
        <>
          <ReviewAiDraftPanel
            manuscriptId={manuscriptId}
            hasFullText={hasFullText}
            onApply={(draft) => {
              if (draft.recommendation) setRecommendation(draft.recommendation);
              setComments(draft.comments);
              setConfidential(draft.confidentialNote ?? '');
              setAiApplied(true);
            }}
          />

          {aiApplied && <p className="assistant-note">{t('reviewAi.applied')}</p>}

          <form className="form-grid" onSubmit={onSubmit}>
          <label className="field">
            <span>{t('reviewTask.recommendation')}</span>
            <select
              value={recommendation}
              onChange={(event) => setRecommendation(event.target.value)}
            >
              {RECOMMENDATION_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {t(`rec.${option}`)}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>{t('reviewTask.comments')}</span>
            <textarea
              rows={5}
              maxLength={10000}
              value={comments}
              onChange={(event) => setComments(event.target.value)}
              required
            />
          </label>

          <label className="field">
            <span>{t('reviewTask.confidential')}</span>
            <textarea
              rows={3}
              maxLength={5000}
              value={confidential}
              onChange={(event) => setConfidential(event.target.value)}
            />
          </label>

          {error && (
            <p className="form-error">
              {error === 'validation' ? t('reviewTask.required') : t('action.error')}
            </p>
          )}

          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? t('reviewTask.submitting') : t('reviewTask.submit')}
            </button>
          </div>
        </form>
        </>
      )}
    </section>
  );
}

function ReviewAiDraftPanel({
  manuscriptId,
  hasFullText,
  onApply,
}: {
  manuscriptId: string;
  hasFullText: boolean;
  onApply: (draft: ReviewTaskResponse) => void;
}) {
  const { t } = useI18n();
  const [instructions, setInstructions] = useState('');
  const [result, setResult] = useState<ReviewTaskResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    setInstructions('');
    setResult(null);
    setError(false);
  }, [manuscriptId]);

  const run = async () => {
    if (!hasFullText) return;

    setLoading(true);
    setError(false);
    try {
      setResult(
        await api.runReviewTask(manuscriptId, {
          instructions: instructions.trim() || undefined,
        }),
      );
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const providerLabel = (provider: ReviewTaskResponse['provider']) => {
    if (provider === 'deepseek') return t('reviewAi.providerDeepseek');
    if (provider === 'workers-ai') return t('reviewAi.providerWorkersAi');
    return t('reviewAi.providerRule');
  };

  return (
    <div className="review-ai">
      <div className="review-ai-head">
        <div>
          <h4>{t('reviewAi.title')}</h4>
          <p className="muted">{t('reviewAi.hint')}</p>
        </div>
      </div>

      {!hasFullText ? (
        <div className="empty-inline">{t('reviewAi.noFullText')}</div>
      ) : (
        <>
          <label className="field">
            <span>{t('reviewAi.instructions')}</span>
            <textarea
              rows={2}
              maxLength={500}
              value={instructions}
              onChange={(event) => setInstructions(event.target.value)}
              placeholder={t('reviewAi.instructionsPlaceholder')}
            />
          </label>

          <div className="action-row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={loading}
              onClick={() => void run()}
            >
              {loading
                ? t('reviewAi.generating')
                : result
                  ? t('reviewAi.regenerate')
                  : t('reviewAi.generate')}
            </button>
          </div>

          {error && (
            <div className="state-card state-card-inline">
              <Icon name="inbox" size={26} />
              <p>{t('reviewAi.error')}</p>
              <button type="button" className="btn btn-outline" onClick={() => void run()}>
                {t('common.retry')}
              </button>
            </div>
          )}

          {loading && (
            <div className="state-card state-card-inline">
              <span className="spinner" />
              <p>{t('reviewAi.generating')}</p>
            </div>
          )}

          {!loading && !error && !result && (
            <p className="assistant-note">{t('reviewAi.empty')}</p>
          )}

          {result && (
            <div className="agent-result">
              <div className="answer-meta">
                <span
                  className={`mode-badge mode-${result.mode === 'generated' ? 'generated' : 'extractive'}`}
                >
                  {result.mode === 'generated'
                    ? t('reviewAi.modeGenerated')
                    : t('reviewAi.modeRule')}
                </span>
                <span className="method-badge method-lexical">
                  {providerLabel(result.provider)}
                </span>
                {result.model && (
                  <span className="method-badge method-lexical">{result.model}</span>
                )}
                <span className={`method-badge method-${result.retrieval}`}>
                  {result.retrieval === 'semantic'
                    ? t('reviewAi.retrievalSemantic')
                    : t('reviewAi.retrievalLexical')}
                </span>
                <span className={`verdict-badge verdict-${result.confidence}`}>
                  {t('reviewAi.confidence')} · {t(`reviewAi.confidence.${result.confidence}`)}
                </span>
              </div>

              <div className="agent-section">
                <span className="agent-label">{t('reviewAi.recommendation')}</span>
                <p className="answer-text">
                  {result.recommendation
                    ? t(`rec.${result.recommendation}`)
                    : t('reviewAi.noRecommendation')}
                </p>
              </div>

              <div className="agent-section">
                <span className="agent-label">{t('reviewAi.summary')}</span>
                <p className="answer-text">{result.summary}</p>
              </div>

              {result.strengths.length > 0 && (
                <div className="agent-section">
                  <span className="agent-label">{t('reviewAi.strengths')}</span>
                  <ul className="review-ai-list">
                    {result.strengths.map((item, index) => (
                      <li key={`${index}-${item.slice(0, 24)}`}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.weaknesses.length > 0 && (
                <div className="agent-section">
                  <span className="agent-label">{t('reviewAi.weaknesses')}</span>
                  <ul className="review-ai-list">
                    {result.weaknesses.map((item, index) => (
                      <li key={`${index}-${item.slice(0, 24)}`}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.questions.length > 0 && (
                <div className="agent-section">
                  <span className="agent-label">{t('reviewAi.questions')}</span>
                  <ul className="review-ai-list">
                    {result.questions.map((item, index) => (
                      <li key={`${index}-${item.slice(0, 24)}`}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="agent-draft">
                <div className="agent-draft-head">
                  <span className="agent-label">{t('reviewAi.comments')}</span>
                  <div className="agent-draft-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onApply(result)}
                    >
                      {t('reviewAi.apply')}
                    </button>
                  </div>
                </div>
                <pre className="draft-letter">{result.comments}</pre>
              </div>

              {result.evidence.length > 0 && (
                <div className="agent-section">
                  <span className="agent-label">{t('reviewAi.evidence')}</span>
                  <ul className="precheck-signals">
                    {result.evidence.map((item, index) => (
                      <li
                        key={`${index}-${item.quote.slice(0, 24)}`}
                        className="precheck-signal"
                      >
                        <blockquote>{item.quote}</blockquote>
                        <div className="precheck-signal-meta">
                          <p>
                            {[
                              item.section,
                              item.page !== null
                                ? t('authorAsk.page', { page: item.page })
                                : null,
                              item.note,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {result.citations.length > 0 && (
                <div className="agent-citations">
                  <span className="agent-label">{t('reviewAi.policies')}</span>
                  <ul>
                    {result.citations.map((citation, index) => (
                      <li key={citation.id}>
                        <span className="citation-index">[{index + 1}]</span>
                        <span>
                          {citation.title} · {citation.section}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="agent-tools">
                <span className="agent-label">{t('reviewAi.tools')}</span>
                <div className="tool-chips">
                  {result.toolTrace.map((trace) => (
                    <span key={trace.tool} className="tool-chip">
                      {trace.tool} · {trace.summary}
                    </span>
                  ))}
                </div>
              </div>

              <p className="assistant-disclaimer">{result.disclaimer}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function EditorAgentPanel({
  manuscriptId,
  onUseDraft,
}: {
  manuscriptId: string;
  onUseDraft: (letter: string, decision?: string) => void;
}) {
  const { t } = useI18n();
  const [question, setQuestion] = useState('');
  const [response, setResponse] = useState<EditorialAgentResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setQuestion('');
    setResponse(null);
    setError(false);
    setCopied(false);
  }, [manuscriptId]);

  const ask = async (text: string) => {
    const trimmed = text.trim();
    if (trimmed.length < 3) return;

    setQuestion(trimmed);
    setLoading(true);
    setError(false);
    setResponse(null);
    try {
      const result = await api.askEditorAgent(manuscriptId, trimmed);
      setResponse(result);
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

  const copyDraft = async () => {
    if (!response?.draftLetter) return;
    try {
      await navigator.clipboard.writeText(response.draftLetter);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access may be unavailable.
    }
  };

  return (
    <section className="card action-panel agent-card">
      <header className="card-head">
        <div>
          <h3>{t('agent.title')}</h3>
          <p>{t('agent.hint')}</p>
        </div>
      </header>

      <form className="ask-form" onSubmit={onSubmit}>
        <textarea
          rows={3}
          maxLength={500}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder={t('agent.placeholder')}
        />
        <div className="ask-actions">
          <span className="muted">{question.length}/500</span>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading || question.trim().length < 3}
          >
            {loading ? t('agent.asking') : t('agent.ask')}
          </button>
        </div>
      </form>

      <div className="suggestion-row">
        <span className="suggestion-label">{t('agent.suggestions')}</span>
        {AGENT_SUGGESTIONS.map((key) => (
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
          <p>{t('agent.error')}</p>
          <button type="button" className="btn btn-outline" onClick={() => void ask(question)}>
            {t('common.retry')}
          </button>
        </div>
      )}

      {loading && (
        <div className="state-card state-card-inline">
          <span className="spinner" />
          <p>{t('agent.asking')}</p>
        </div>
      )}

      {!loading && !error && !response && (
        <div className="state-card state-card-inline assistant-empty">
          <Icon name="sparkles" size={26} />
          <p>{t('agent.empty')}</p>
        </div>
      )}

      {response && (
        <div className="agent-result">
          <div className="answer-meta">
            <span
              className={`mode-badge mode-${response.mode === 'generated' ? 'generated' : 'extractive'}`}
            >
              {response.mode === 'generated' ? t('agent.modeGenerated') : t('agent.modeRule')}
            </span>
            <span
              className={`method-badge ${response.intent === 'decision' ? 'method-semantic' : 'method-lexical'}`}
            >
              {response.intent === 'decision'
                ? t('agent.intentDecision')
                : t('agent.intentGeneral')}
            </span>
          </div>

          <div className="agent-section">
            <span className="agent-label">{t('agent.answer')}</span>
            <p className="answer-text">{response.answer}</p>
          </div>

          {response.recommendedAction && (
            <div className="agent-action-box">
              <span className="agent-label">{t('agent.action')}</span>
              <p>{response.recommendedAction}</p>
            </div>
          )}

          <div className="agent-tools">
            <span className="agent-label">{t('agent.tools')}</span>
            <div className="tool-chips">
              {response.tools.map((tool) => (
                <span key={tool.tool} className="tool-chip">
                  {t(AGENT_TOOL_LABELS[tool.tool] ?? tool.tool)} · {tool.summary}
                </span>
              ))}
            </div>
          </div>

          {response.citations.length > 0 && (
            <div className="agent-citations">
              <span className="agent-label">{t('agent.sources')}</span>
              <ul>
                {response.citations.map((citation, index) => (
                  <li key={citation.id}>
                    <span className="citation-index">[{index + 1}]</span>
                    <span>
                      {citation.title} · {citation.section}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {response.draftLetter && (
            <div className="agent-draft">
              <div className="agent-draft-head">
                <span className="agent-label">{t('agent.draft')}</span>
                <div className="agent-draft-actions">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => void copyDraft()}
                  >
                    {copied ? t('agent.copied') : t('agent.copy')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() =>
                      onUseDraft(
                        response.draftLetter ?? '',
                        response.suggestedDecision ?? undefined,
                      )
                    }
                  >
                    {t('agent.useDraft')}
                  </button>
                </div>
              </div>
              <pre className="draft-letter">{response.draftLetter}</pre>
            </div>
          )}

          <p className="assistant-disclaimer">{t('agent.disclaimer')}</p>
        </div>
      )}
    </section>
  );
}

function ParsePanel({
  manuscriptId,
  file,
  canParse,
  onDone,
}: {
  manuscriptId: string;
  file: NonNullable<ManuscriptDetailResponse['file']>;
  canParse: boolean;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [status, setStatus] = useState(file.parseStatus);
  const [error, setError] = useState<string | null>(file.parseError);
  const [running, setRunning] = useState(false);
  const [stalled, setStalled] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    setStatus(file.parseStatus);
    setError(file.parseError);
  }, [file.parseStatus, file.parseError]);

  useEffect(() => {
    if (canParse && file.parseStatus === 'pending' && !started.current) {
      started.current = true;
      void run();
    }
  }, [canParse, file.parseStatus]);

  useEffect(() => {
    if (status !== 'parsing') {
      setStalled(false);
      return;
    }
    const timer = setTimeout(() => setStalled(true), 90_000);
    return () => clearTimeout(timer);
  }, [status]);

  useEffect(() => {
    if (status !== 'parsing') return;
    const timer = setInterval(onDone, 2500);
    return () => clearInterval(timer);
  }, [status, onDone]);

  async function run() {
    setRunning(true);
    setStatus('parsing');
    setError(null);
    setStalled(false);
    try {
      await api.parseManuscript(manuscriptId);
      setStatus('ready');
      onDone();
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409) {
        setStatus('parsing');
        return;
      }
      setStatus('failed');
      setError(t('parse.failedHint'));
      onDone();
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="card action-panel">
      <header className="card-head">
        <div>
          <h3>{t('parse.title')}</h3>
          <p>
            {file.name} · {Math.max(1, Math.round(file.size / 1024))} KB
          </p>
        </div>
      </header>

      {status === 'ready' && (
        <div className="state-card state-card-inline">
          <Icon name="file" size={18} />
          <p>{t('parse.ready')}</p>
        </div>
      )}

      {status === 'parsing' && (
        <div className="state-card state-card-inline">
          <span className="spinner" />
          <p>{stalled ? t('parse.stalled') : t('parse.parsing')}</p>
        </div>
      )}

      {status === 'pending' && (
        <p className="muted">{canParse ? t('parse.pending') : t('parse.wait')}</p>
      )}

      {status === 'failed' && (
        <div>
          <p className="form-error">{error ?? t('parse.failedHint')}</p>
          <p className="muted">{t('parse.failedHelp')}</p>
        </div>
      )}

      {(status === 'pending' || status === 'failed' || (status === 'parsing' && stalled)) &&
        canParse && (
          <div className="action-row">
            <button
              type="button"
              className="btn btn-outline"
              disabled={running}
              onClick={() => void run()}
            >
              {status === 'pending' ? t('parse.run') : t('parse.retry')}
            </button>
          </div>
        )}
    </section>
  );
}

function AuthorAskPanel({
  manuscriptId,
  hasFullText,
}: {
  manuscriptId: string;
  hasFullText: boolean;
}) {
  const { t } = useI18n();
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<AuthorAskTurnView[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<'missing' | 'server' | null>(null);

  useEffect(() => {
    setQuestion('');
    setTurns([]);
    setError(null);
  }, [manuscriptId]);

  const ask = async (text: string) => {
    const trimmed = text.trim();
    if (trimmed.length < 3) return;

    if (!hasFullText) {
      setError('missing');
      return;
    }

    const history = turns.map((turn) => ({
      question: turn.question,
      answer: turn.response.answer ?? '',
    }));

    setQuestion(trimmed);
    setLoading(true);
    setError(null);
    try {
      const result = await api.askManuscript(manuscriptId, trimmed, history);
      setTurns((previous) => [...previous, { question: trimmed, response: result }]);
      setQuestion('');
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status === 409 ? 'missing' : 'server');
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void ask(question);
  };

  const sourceLabel = (source: AuthorAskSource) => {
    if (source.kind === 'manuscript') return t('authorAsk.sourceManuscript');
    if (source.kind === 'review') return t('authorAsk.sourceReview');
    if (source.kind === 'decision') return t('authorAsk.sourceDecision');
    return source.title;
  };

  const sourceMeta = (source: AuthorAskSource) => {
    const parts: string[] = [];
    if (source.kind === 'manuscript') {
      if (source.section) parts.push(source.section);
      if (source.page !== null) parts.push(t('authorAsk.page', { page: source.page }));
    } else if (source.kind === 'review' || source.kind === 'decision') {
      if (source.section) parts.push(t(`rec.${source.section}`));
    } else if (source.section) {
      parts.push(source.section);
    }
    return parts.join(' · ');
  };

  return (
    <section className="card action-panel agent-card">
      <header className="card-head">
        <div>
          <h3>{t('authorAsk.title')}</h3>
          <p>{t('authorAsk.hint')}</p>
        </div>
      </header>

      {!hasFullText ? (
        <div className="empty-inline">{t('authorAsk.noFullText')}</div>
      ) : (
        <>
          <form className="ask-form" onSubmit={onSubmit}>
            <textarea
              rows={3}
              maxLength={500}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder={t('authorAsk.placeholder')}
            />
            <div className="ask-actions">
              <span className="muted">{question.length}/500</span>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading || question.trim().length < 3}
              >
                {loading ? t('authorAsk.asking') : t('authorAsk.ask')}
              </button>
            </div>
          </form>

          <div className="suggestion-row">
            <span className="suggestion-label">{t('authorAsk.suggestions')}</span>
            {AUTHOR_ASK_SUGGESTIONS.map((key) => (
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
              <p>{error === 'missing' ? t('authorAsk.noFullText') : t('authorAsk.error')}</p>
              <button type="button" className="btn btn-outline" onClick={() => void ask(question)}>
                {t('common.retry')}
              </button>
            </div>
          )}

          {loading && (
            <div className="state-card state-card-inline">
              <span className="spinner" />
              <p>{t('authorAsk.asking')}</p>
            </div>
          )}

          {!loading && !error && turns.length === 0 && (
            <div className="state-card state-card-inline assistant-empty">
              <Icon name="sparkles" size={26} />
              <p>{t('authorAsk.empty')}</p>
            </div>
          )}

          {turns.map((turn, turnIndex) => (
            <div className="answer-block" key={`${turnIndex}-${turn.question.slice(0, 24)}`}>
              <p className="assistant-note">
                <strong>{t('authorAsk.questionLabel')}</strong> · {turn.question}
              </p>

              <div className="answer-meta">
                <span className={`mode-badge mode-${turn.response.mode}`}>
                  {turn.response.mode === 'generated'
                    ? t('authorAsk.modeGenerated')
                    : t('authorAsk.modeExtractive')}
                </span>
                <span className={`method-badge method-${turn.response.retrieval}`}>
                  {turn.response.retrieval === 'semantic'
                    ? t('authorAsk.retrievalSemantic')
                    : t('authorAsk.retrievalLexical')}
                </span>
                {turn.response.model && (
                  <span className="method-badge method-lexical">{turn.response.model}</span>
                )}
              </div>

              {turn.response.mode === 'generated' && turn.response.answer ? (
                <p className="answer-text">{turn.response.answer}</p>
              ) : turn.response.sources.length > 0 ? (
                <>
                  <p className="assistant-note">{t('authorAsk.extractiveNote')}</p>
                  <div className="extractive-list">
                    {turn.response.sources.slice(0, 5).map((source, index) => (
                      <div key={source.id} className="extractive-item">
                        <span className="citation-index">[{index + 1}]</span>
                        <div>
                          <p>{source.excerpt}</p>
                          <span className="muted">
                            {sourceLabel(source)}
                            {sourceMeta(source) ? ` · ${sourceMeta(source)}` : ''}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="assistant-note">{t('authorAsk.noResults')}</p>
              )}

              {turn.response.sources.length > 0 && (
                <div className="sources">
                  <h4>{t('authorAsk.sources')}</h4>
                  <ol className="source-list">
                    {turn.response.sources.map((source, index) => (
                      <li key={source.id}>
                        <span className="citation-index">[{index + 1}]</span>
                        <div>
                          <strong>{sourceLabel(source)}</strong>
                          {sourceMeta(source) && <span>{sourceMeta(source)}</span>}
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {turnIndex === turns.length - 1 && (
                <p className="assistant-disclaimer">{turn.response.disclaimer}</p>
              )}
            </div>
          ))}
        </>
      )}
    </section>
  );
}

function PrecheckPanel({
  manuscriptId,
  hasFullText,
}: {
  manuscriptId: string;
  hasFullText: boolean;
}) {
  const { t } = useI18n();
  const [result, setResult] = useState<PrecheckResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<'missing' | 'server' | null>(null);

  useEffect(() => {
    setResult(null);
    setError(null);
  }, [manuscriptId]);

  const run = async (focus: 'summary' | 'style' | 'both') => {
    if (!hasFullText) {
      setError('missing');
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);
    try {
      setResult(await api.precheckManuscript(manuscriptId, { focus }));
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status === 409 ? 'missing' : 'server');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="card action-panel precheck-card">
      <header className="card-head">
        <div>
          <h3>{t('precheck.title')}</h3>
          <p>{t('precheck.hint')}</p>
        </div>
      </header>

      {!hasFullText ? (
        <div className="empty-inline">{t('precheck.noFullText')}</div>
      ) : (
        <>
          <div className="action-row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={loading}
              onClick={() => void run('both')}
            >
              {loading ? t('precheck.running') : t('precheck.runBoth')}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={loading}
              onClick={() => void run('summary')}
            >
              {t('precheck.runSummary')}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={loading}
              onClick={() => void run('style')}
            >
              {t('precheck.runStyle')}
            </button>
          </div>

          {error && (
            <p className="form-error">
              {error === 'missing' ? t('precheck.noFullText') : t('precheck.error')}
            </p>
          )}

          {loading && (
            <div className="state-card state-card-inline">
              <span className="spinner" />
              <p>{t('precheck.running')}</p>
            </div>
          )}

          {result && (
            <div className="precheck-result">
              <div className="answer-meta">
                <span
                  className={`mode-badge mode-${result.mode === 'generated' ? 'generated' : 'extractive'}`}
                >
                  {result.mode === 'generated'
                    ? t('precheck.modeGenerated')
                    : t('precheck.modeHeuristic')}
                </span>
                <span className={`verdict-badge verdict-${result.verdict}`}>
                  {t('precheck.verdict')} · {t(`precheck.verdict.${result.verdict}`)}
                </span>
                {result.model && <span className="method-badge method-lexical">{result.model}</span>}
              </div>

              <div className="agent-section">
                <span className="agent-label">{t('precheck.summary')}</span>
                <p className="answer-text">{result.summary}</p>
              </div>

              <div className="agent-section">
                <span className="agent-label">{t('precheck.signals')}</span>
                {result.signals.length === 0 ? (
                  <p className="muted">{t('precheck.noSignals')}</p>
                ) : (
                  <ul className="precheck-signals">
                    {result.signals.map((signal, index) => (
                      <li key={`${signal.quote.slice(0, 24)}-${index}`} className="precheck-signal">
                        <blockquote>{signal.quote}</blockquote>
                        <div className="precheck-signal-meta">
                          <span className={`pill verdict-${signal.confidence}`}>
                            {t(`precheck.confidence.${signal.confidence}`)}
                          </span>
                          <p>{signal.reason}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="agent-tools">
                <span className="agent-label">{t('precheck.stats')}</span>
                <div className="tool-chips">
                  <span className="tool-chip">
                    {t('precheck.statChars')} · {result.stats.charCount}
                  </span>
                  <span className="tool-chip">
                    {t('precheck.statWords')} · {result.stats.wordCount}
                  </span>
                  <span className="tool-chip">
                    {t('precheck.statSentences')} · {result.stats.sentenceCount}
                  </span>
                  <span className="tool-chip">
                    {t('precheck.statAvg')} · {result.stats.avgSentenceLength}
                  </span>
                  <span className="tool-chip">
                    {t('precheck.statRepeated')} ·{' '}
                    {Math.round(result.stats.repeatedSentenceRatio * 100)}%
                  </span>
                  <span className="tool-chip">
                    {t('precheck.statTemplates')} · {result.stats.templateHits}
                  </span>
                </div>
              </div>

              <p className="assistant-disclaimer">{t('precheck.disclaimer')}</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function ReferenceCheckPanel({ manuscriptId }: { manuscriptId: string }) {
  const { t, locale } = useI18n();
  const [report, setReport] = useState<ReferenceCheckReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<'missing' | 'server' | null>(null);

  useEffect(() => {
    setReport(null);
    setError(null);
  }, [manuscriptId]);

  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.verifyReferences(manuscriptId);
      setReport(result.report);
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status === 409 ? 'missing' : 'server');
    } finally {
      setLoading(false);
    }
  };

  const problemCount = report
    ? report.summary.retracted +
      report.summary.doiMismatch +
      report.summary.notFound +
      report.summary.unavailable
    : 0;

  return (
    <section className="card refcheck-card">
      <header className="card-head">
        <div>
          <h3>{t('refCheck.title')}</h3>
          <p>{t('refCheck.hint')}</p>
        </div>
        <span className="mode-badge mode-generated">Crossref</span>
      </header>

      <div className="action-row">
        <button
          type="button"
          className="btn btn-primary"
          disabled={loading}
          onClick={() => void run()}
        >
          {loading ? t('refCheck.running') : t('refCheck.run')}
        </button>
        {report && (
          <span className="muted">
            {t('refCheck.checked', {
              n: report.items.filter((item) => item.status !== 'unchecked').length,
            })}{' '}
            · {formatDate(report.checkedAt, locale)}
          </span>
        )}
      </div>

      {error && (
        <p className="form-error">
          {error === 'missing' ? t('refCheck.noFullText') : t('refCheck.error')}
        </p>
      )}

      {loading && (
        <div className="state-card state-card-inline">
          <span className="spinner" />
          <p>{t('refCheck.running')}</p>
        </div>
      )}

      {report && (
        <div className="refcheck-result">
          <div className="refcheck-summary">
            <span className="refcheck-stat refcheck-stat-ok">
              {t('refCheck.status.verified')} · {report.summary.verified + report.summary.matched}
            </span>
            {report.summary.retracted > 0 && (
              <span className="refcheck-stat refcheck-stat-danger">
                {t('refCheck.status.retracted')} · {report.summary.retracted}
              </span>
            )}
            {report.summary.doiMismatch > 0 && (
              <span className="refcheck-stat refcheck-stat-warn">
                {t('refCheck.status.doi_mismatch')} · {report.summary.doiMismatch}
              </span>
            )}
            {report.summary.notFound > 0 && (
              <span className="refcheck-stat refcheck-stat-warn">
                {t('refCheck.status.not_found')} · {report.summary.notFound}
              </span>
            )}
            {report.summary.unavailable > 0 && (
              <span className="refcheck-stat refcheck-stat-danger">
                {t('refCheck.status.unavailable')} · {report.summary.unavailable}
              </span>
            )}
            {report.summary.unchecked > 0 && (
              <span className="refcheck-stat">
                {t('refCheck.unchecked')} · {report.summary.unchecked}
              </span>
            )}
          </div>

          {problemCount === 0 && (
            <p className="form-success">{t('refCheck.allClear')}</p>
          )}

          <ul className="refcheck-list">
            {report.items.map((item) => {
              const record = item.crossref;
              return (
                <li key={item.index} className={`refcheck-item refcheck-item-${item.status}`}>
                  <div className="refcheck-item-head">
                    <span className={`refcheck-badge refcheck-badge-${item.status}`}>
                      {t(`refCheck.status.${item.status}`)}
                    </span>
                    <span className="refcheck-item-title">
                      {record?.title ?? item.raw.slice(0, 160)}
                    </span>
                  </div>
                  <div className="refcheck-meta">
                    {record?.containerTitle && <span>{record.containerTitle}</span>}
                    {record?.year && <span>{record.year}</span>}
                    {record?.authors.length ? (
                      <span>{record.authors.slice(0, 3).join(', ')}</span>
                    ) : null}
                    {record?.url && (
                      <a href={record.url} target="_blank" rel="noreferrer noopener">
                        {record.doi}
                      </a>
                    )}
                  </div>
                  {item.note && <p className="refcheck-note">{item.note}</p>}
                </li>
              );
            })}
          </ul>

          <p className="assistant-disclaimer">{t('refCheck.disclaimer')}</p>
        </div>
      )}
    </section>
  );
}
