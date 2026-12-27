import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { api, useApi, type Settings, type User } from '@/lib/api';
import { t, useI18n } from '@/lib/i18n';
import { PAGES } from '@/pages';
import LoginPage from '@/pages/Login';

interface Session {
  user: User;
  settings: Settings;
  reloadSettings: () => void;
  refreshPending: () => void;
}
const SessionContext = createContext<Session | null>(null);
export const useSession = () => useContext(SessionContext)!;

const FALLBACK: Settings = { name: 'KAJIPharm', address: '', phone: '', tin: '', receipt_footer: '', expiry_days: 90 };

export default function App() {
  // Subscribing to language ensures every screen re-renders on EN/SW switch.
  useI18n();
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    api<{ user: User }>('auth/me').then((d) => setUser(d.user), () => setUser(null));
    const out = () => setUser(null);
    window.addEventListener('kj-signed-out', out);
    return () => window.removeEventListener('kj-signed-out', out);
  }, []);

  const signOut = useCallback(async () => {
    await api('auth/logout', {}).catch(() => {});
    setUser(null);
  }, []);

  if (user === undefined) return <div className="grid min-h-screen place-items-center text-sm text-muted">{t('Loading...')}</div>;
  if (!user) return <LoginPage onSignedIn={setUser} />;
  return <Signed user={user} onSignOut={signOut} />;
}

function Signed({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const { pathname } = useLocation();
  const settings = useApi<Settings>('settings');
  const dashboard = useApi<{ pending: number }>(user.role === 'admin' ? 'reports/dashboard' : null);
  const { reload: refreshPending } = dashboard;
  useEffect(() => refreshPending(), [pathname, refreshPending]);

  const session = { user, settings: settings.data ?? FALLBACK, reloadSettings: settings.reload, refreshPending };
  return (
    <SessionContext.Provider value={session}>
      <AppShell user={user} businessName={session.settings.name} pending={dashboard.data?.pending ?? 0} onSignOut={onSignOut}>
        <Routes>
          {PAGES.filter((p) => p.roles.includes(user.role)).map((p) => (
            <Route key={p.path} path={p.path} element={<p.Component />} />
          ))}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </SessionContext.Provider>
  );
}
