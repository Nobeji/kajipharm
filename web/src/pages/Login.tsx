import { useState } from 'react';
import { motion } from 'framer-motion';
import { Logo } from '@/components/AppShell';
import { Alert, Field } from '@/components/kit';
import { api, type User } from '@/lib/api';
import { LanguageToggle, t } from '@/lib/i18n';

export default function LoginPage({ onSignedIn }: { onSignedIn: (u: User) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onSignedIn((await api<{ user: User }>('auth/login', { username: username.trim(), password })).user);
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-[#f7f8fc] lg:grid-cols-2">
      <div className="blue-silk relative hidden flex-col justify-end overflow-hidden p-14 text-white lg:flex">
        <div className="silk-lines absolute inset-0" />
        <div className="relative">
          <h2 className="max-w-md text-4xl font-normal leading-tight tracking-tight">{t('The counter, the stock and the books of your pharmacy in one place.')}</h2>
          <p className="mt-4 text-sm text-white/75">{t('Dar es Salaam, Tanzania')}</p>
        </div>
      </div>
      <div className="flex items-center justify-center px-5 py-12">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="w-full max-w-sm">
          <div className="flex items-center justify-between">
            <Logo className="text-2xl" />
            <LanguageToggle compact />
          </div>
          <h1 className="mt-10 text-3xl font-normal tracking-tight text-ink">{t('Sign in')}</h1>
          <p className="mt-1.5 text-sm text-muted">{t('Use the account your administrator gave you.')}</p>
          <form onSubmit={submit} className="mt-8 space-y-4">
            {error && <Alert>{error}</Alert>}
            <Field label={t('Username')} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" autoFocus required />
            <div>
              <Field label={t('Password')} type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
              <label className="mt-2 flex items-center gap-2 text-xs text-muted">
                <input type="checkbox" className="accent-brand-600" checked={show} onChange={(e) => setShow(e.target.checked)} /> {t('Show password')}
              </label>
            </div>
            <button type="submit" disabled={busy} className="w-full rounded-full bg-brand-600 py-3.5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(15,118,110,0.30)] transition hover:bg-brand-700 disabled:opacity-50">
              {busy ? t('Signing in...') : t('Sign in')}
            </button>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
