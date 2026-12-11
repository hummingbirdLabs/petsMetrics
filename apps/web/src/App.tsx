import { useEffect } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import { I18nProvider, useI18n } from './i18n';
import { AppShell } from './components/AppShell';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Manuscripts } from './pages/Manuscripts';
import { ManuscriptDetail } from './pages/ManuscriptDetail';
import { AgentWorkspace } from './pages/AgentWorkspace';
import { NewSubmission } from './pages/NewSubmission';
import { PolicyAssistant } from './pages/PolicyAssistant';
import { Knowledge } from './pages/Knowledge';

function Splash() {
  const { t } = useI18n();
  return (
    <div className="splash">
      <div className="brand-mark brand-mark-lg">FV</div>
      <span>{t('common.loading')}</span>
    </div>
  );
}

function RequireAuth() {
  const { boot, loading } = useAuth();
  if (loading) return <Splash />;
  if (!boot) return <Navigate to="/login" replace />;
  return <Outlet />;
}

function NotFound() {
  const { t } = useI18n();
  return (
    <div className="page">
      <div className="state-card">
        <p className="state-title">{t('common.notFound')}</p>
        <a href="/" className="btn btn-outline">
          {t('common.back')}
        </a>
      </div>
    </div>
  );
}

function ScrollToTop() {
  const location = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  return null;
}

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <ScrollToTop />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<RequireAuth />}>
            <Route element={<AppShell />}>
              <Route index element={<Dashboard />} />
              <Route path="manuscripts" element={<Manuscripts />} />
              <Route path="manuscripts/new" element={<NewSubmission />} />
              <Route path="manuscripts/:id" element={<ManuscriptDetail />} />
              <Route path="agent" element={<AgentWorkspace />} />
              <Route path="assistant" element={<PolicyAssistant />} />
              <Route path="knowledge" element={<Knowledge />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </I18nProvider>
  );
}
