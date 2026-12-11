import { useState } from 'react';
import type { FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';

const DEMO_ACCOUNTS = [
  { email: 'editor@vertex.demo', name: 'Elena Marsh', labelKey: 'login.demoEditor' },
  { email: 'author@vertex.demo', name: 'Liang Chen', labelKey: 'login.demoAuthor' },
  { email: 'reviewer@vertex.demo', name: 'Amina Yusuf', labelKey: 'login.demoReviewer' },
  { email: 'admin@vertex.demo', name: 'Wei Zhang', labelKey: 'login.demoAdmin' },
];

export function Login() {
  const { boot, login } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const navigate = useNavigate();
  const [email, setEmail] = useState('editor@vertex.demo');
  const [password, setPassword] = useState('demo1234');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(false);

  if (boot) return <Navigate to="/" replace />;

  const doLogin = async (emailValue: string, passwordValue: string) => {
    setSubmitting(true);
    setError(false);
    try {
      await login(emailValue, passwordValue);
      navigate('/', { replace: true });
    } catch {
      setError(true);
      setSubmitting(false);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void doLogin(email.trim(), password);
  };

  return (
    <div className="login-page">
      <section className="login-visual">
        <div className="orbit orbit-1" />
        <div className="orbit orbit-2" />
        <div className="orbit orbit-3" />

        <div className="login-visual-inner">
          <div className="brand brand-light">
            <div className="brand-mark">FV</div>
            <div>
              <div className="brand-name">Future Vertex</div>
              <div className="brand-suite">{t('app.suite')}</div>
            </div>
          </div>

          <div className="login-copy">
            <div className="eyebrow light">{t('login.eyebrow')}</div>
            <h1>{t('login.headline')}</h1>
            <p className="login-lead">{t('login.lead')}</p>
            <ul className="login-points">
              <li>{t('login.point1')}</li>
              <li>{t('login.point2')}</li>
              <li>{t('login.point3')}</li>
            </ul>
          </div>

          <footer className="login-visual-foot">
            <span>{t('login.issue')}</span>
            <span className="foot-rule" />
            <span className="mono">FUTURE VERTEX</span>
          </footer>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-lang" role="group" aria-label="Language">
          <button
            type="button"
            className={locale === 'zh' ? 'active' : ''}
            onClick={() => setLocale('zh')}
          >
            中文
          </button>
          <button
            type="button"
            className={locale === 'en' ? 'active' : ''}
            onClick={() => setLocale('en')}
          >
            EN
          </button>
        </div>

        <div className="login-card">
          <h2>{t('login.title')}</h2>
          <p className="login-subtitle">{t('login.subtitle')}</p>

          <form onSubmit={onSubmit} className="login-form">
            <label>
              <span>{t('login.email')}</span>
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            <label>
              <span>{t('login.password')}</span>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </label>

            {error && (
              <p className="form-error" role="alert">
                {t('login.error')}
              </p>
            )}

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? t('login.submitting') : t('login.submit')}
            </button>
          </form>

          <div className="login-divider">
            <span>{t('login.demo')}</span>
          </div>

          <div className="demo-grid">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                className="demo-account"
                disabled={submitting}
                onClick={() => {
                  setEmail(account.email);
                  setPassword('demo1234');
                  void doLogin(account.email, 'demo1234');
                }}
              >
                <span className="demo-role">{t(account.labelKey)}</span>
                <strong>{account.name}</strong>
                <span className="demo-email">{account.email}</span>
              </button>
            ))}
          </div>

          <p className="login-hint">{t('login.passwordHint')}</p>
        </div>

        <footer className="login-footer">{t('login.footer')}</footer>
      </section>
    </div>
  );
}
