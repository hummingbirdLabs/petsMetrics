import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Bootstrap } from '@vertex/shared';
import { api } from './api';

interface AuthContextValue {
  boot: Bootstrap | null;
  loading: boolean;
  activeJournalId: string | null;
  setActiveJournalId: (id: string | null) => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  switchTenant: (tenantId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeJournalId, setActiveJournalIdState] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .me()
      .then((data) => {
        if (!cancelled) setBoot(data);
      })
      .catch(() => {
        // 401 simply means no active session.
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await api.login(email, password);
    setBoot(data);
    setActiveJournalIdState(null);
  }, []);

  const logout = useCallback(async () => {
    await api.logout().catch(() => undefined);
    setBoot(null);
  }, []);

  const switchTenant = useCallback(async (tenantId: string) => {
    const data = await api.switchTenant(tenantId);
    setBoot(data);
    setActiveJournalIdState(null);
  }, []);

  const setActiveJournalId = useCallback((id: string | null) => {
    setActiveJournalIdState(id);
  }, []);

  const value = useMemo(
    () => ({
      boot,
      loading,
      activeJournalId,
      setActiveJournalId,
      login,
      logout,
      switchTenant,
    }),
    [boot, loading, activeJournalId, setActiveJournalId, login, logout, switchTenant],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
