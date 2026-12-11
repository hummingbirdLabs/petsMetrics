import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Icon } from './Icon';
import type { IconName } from './Icon';
import { initials } from '../lib/format';

interface NavItem {
  labelKey: string;
  to: string;
  icon: IconName;
  end?: boolean;
  soon?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { labelKey: 'nav.dashboard', to: '/', icon: 'grid', end: true },
  { labelKey: 'nav.manuscripts', to: '/manuscripts', icon: 'file' },
  { labelKey: 'nav.agent', to: '/agent', icon: 'sparkles' },
  { labelKey: 'nav.assistant', to: '/assistant', icon: 'sparkles' },
  { labelKey: 'nav.knowledge', to: '/knowledge', icon: 'book' },
  { labelKey: 'nav.reviews', to: '/reviews', icon: 'users', soon: true },
  { labelKey: 'nav.production', to: '/production', icon: 'printer', soon: true },
  { labelKey: 'nav.analytics', to: '/analytics', icon: 'chart', soon: true },
  { labelKey: 'nav.settings', to: '/settings', icon: 'settings', soon: true },
];

export function AppShell() {
  const { boot, logout, switchTenant, activeJournalId, setActiveJournalId } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    setNavOpen(false);
  }, [location.pathname]);

  if (!boot || !boot.activeTenant) return null;

  const pageTitle = location.pathname.startsWith('/manuscripts')
    ? t('nav.manuscripts')
    : location.pathname.startsWith('/agent')
      ? t('nav.agent')
      : location.pathname.startsWith('/assistant')
        ? t('nav.assistant')
      : location.pathname.startsWith('/knowledge')
        ? t('nav.knowledge')
        : t('nav.dashboard');

  const handleTenantChange = async (tenantId: string) => {
    if (tenantId === boot.activeTenant?.id) return;
    setSwitching(true);
    try {
      await switchTenant(tenantId);
      navigate('/');
    } finally {
      setSwitching(false);
    }
  };

  const handleJournalSelect = (journalId: string | null) => {
    setActiveJournalId(journalId);
    if (location.pathname.startsWith('/manuscripts/')) navigate('/manuscripts');
  };

  return (
    <div className={`shell${navOpen ? ' nav-open' : ''}`}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">FV</div>
          <div>
            <div className="brand-name">Future Vertex</div>
            <div className="brand-suite">{t('app.suite')}</div>
          </div>
        </div>

        <div className="sidebar-section">
          <div className="sidebar-label">{t('nav.workspace')}</div>
          <div className="tenant-select">
            <select
              value={boot.activeTenant.id}
              disabled={switching}
              onChange={(event) => void handleTenantChange(event.target.value)}
              aria-label={t('nav.workspace')}
            >
              {boot.tenants.map((tenant) => (
                <option key={tenant.id} value={tenant.id}>
                  {tenant.name}
                </option>
              ))}
            </select>
            <Icon name="chevronDown" size={14} />
          </div>
        </div>

        <div className="sidebar-section">
          <div className="sidebar-label">
            <span>{t('nav.journals')}</span>
            <span className="sidebar-count">{boot.journals.length}</span>
          </div>
          <div className="journal-list">
            <button
              type="button"
              className={`journal-item${activeJournalId === null ? ' active' : ''}`}
              onClick={() => handleJournalSelect(null)}
            >
              <Icon name="layers" size={16} />
              <span>{t('nav.allJournals')}</span>
            </button>
            {boot.journals.map((journal) => (
              <button
                key={journal.id}
                type="button"
                className={`journal-item${activeJournalId === journal.id ? ' active' : ''}`}
                onClick={() => handleJournalSelect(journal.id)}
                title={journal.field}
              >
                <Icon name="book" size={16} />
                <span>{journal.name}</span>
              </button>
            ))}
          </div>
        </div>

        <nav className="nav" aria-label={t('nav.menu')}>
          {NAV_ITEMS.map((item) =>
            item.soon ? (
              <span key={item.to} className="nav-item nav-item-soon">
                <Icon name={item.icon} size={17} />
                <span>{t(item.labelKey)}</span>
                <span className="soon-badge">{t('nav.soon')}</span>
              </span>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
              >
                <Icon name={item.icon} size={17} />
                <span>{t(item.labelKey)}</span>
              </NavLink>
            ),
          )}
        </nav>

        <div className="sidebar-footer">{t('sidebar.note')}</div>
      </aside>

      <button
        type="button"
        className="nav-overlay"
        aria-label={t('nav.menu')}
        onClick={() => setNavOpen(false)}
      />

      <div className="shell-main">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn mobile-menu"
            aria-label={t('nav.menu')}
            onClick={() => setNavOpen(true)}
          >
            <Icon name="menu" size={20} />
          </button>

          <div className="topbar-heading">
            <span className="topbar-eyebrow">{boot.activeTenant.name}</span>
            <h1>{pageTitle}</h1>
          </div>

          <div className="topbar-spacer" />

          <span className="demo-chip">
            <span className="demo-dot" />
            {t('topbar.demo')}
          </span>

          <div className="lang-switch" role="group" aria-label="Language">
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

          <div className="topbar-user">
            <div className="avatar">{initials(boot.user.name)}</div>
            <div className="topbar-user-text">
              <strong>{boot.user.name}</strong>
              <span>{t(`role.${boot.role}`)}</span>
            </div>
          </div>

          <button
            type="button"
            className="icon-btn"
            title={t('topbar.logout')}
            aria-label={t('topbar.logout')}
            onClick={() => {
              void logout().then(() => navigate('/login'));
            }}
          >
            <Icon name="logout" size={18} />
          </button>
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
