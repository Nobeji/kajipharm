// Sidebar and top bar, following the mkononi360 app shell.
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import type { User } from '@/lib/api';
import { LanguageToggle, t } from '@/lib/i18n';
import { PAGES } from '@/pages';

const navStroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`flex items-center gap-2.5 font-semibold tracking-tight text-ink ${className}`}>
      <span className="grid h-8 w-8 place-items-center rounded-xl bg-brand-600 text-white">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
      </span>
      <span>KAJI<span className="text-brand-600">Pharm</span></span>
    </span>
  );
}

function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('theme-dark'));
  const toggle = () => {
    document.documentElement.classList.toggle('theme-dark', !dark);
    localStorage.setItem('kj-theme', dark ? 'light' : 'dark');
    setDark(!dark);
  };
  return (
    <button type="button" onClick={toggle} aria-label={dark ? t('Light mode') : t('Dark mode')} title={dark ? t('Light mode') : t('Dark mode')} className="grid h-9 w-9 place-items-center rounded-full border border-line bg-white text-muted hover:text-ink">
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" {...navStroke}>
        {dark ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" /></> : <path d="M20 14.5A8 8 0 0 1 9.500 4 8 8 0 1 0 20 14.500z" />}
      </svg>
    </button>
  );
}

export function AppShell({ user, businessName, pending, onSignOut, children }: { user: User; businessName: string; pending: number; onSignOut: () => void; children: React.ReactNode }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setOpen(false);
    setMenu(false);
    window.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [menu]);

  const nav = PAGES.filter((p) => p.roles.includes(user.role));
  const initials = user.name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

  const sidebar = (id: string) => (
    <div className="flex h-full flex-col">
      <div className="flex flex-col items-start gap-2 px-6 pb-6 pt-6">
        <Logo className="text-[22px]" />
        <span className="ml-[42px] rounded-full bg-brand-600 px-2.5 py-1 text-[11px] font-semibold text-white">POS</span>
      </div>
      <nav className="nav-scroll flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
        {nav.map((item, i) => {
          const active = pathname === item.path;
          return (
            <div key={item.path}>
              {item.section && item.section !== nav[i - 1]?.section && <p className="px-4 pb-1.5 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted/70">{t(item.section)}</p>}
              <Link to={item.path} className={`relative flex items-center gap-3 rounded-2xl px-4 py-2.5 text-sm transition-colors ${active ? 'text-brand-700' : 'text-muted hover:bg-[#f0fdfa] hover:text-ink'}`}>
                {active && <motion.span layoutId={`${id}-nav`} className="absolute inset-0 rounded-2xl bg-brand-50" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
                <svg viewBox="0 0 24 24" className="relative h-[18px] w-[18px]" aria-hidden="true" {...navStroke}>{item.icon}</svg>
                <span className="relative flex-1">{t(item.label)}</span>
                {item.path === '/approvals' && pending > 0 && <span className="relative grid h-5 min-w-5 place-items-center rounded-full bg-brand-600 px-1.5 text-[11px] font-semibold text-white">{pending}</span>}
              </Link>
            </div>
          );
        })}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f7f8fc] text-ink">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-white lg:block">{sidebar('desktop')}</aside>
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-ink/30 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside className="fixed inset-y-0 left-0 z-50 w-72 bg-white shadow-2xl lg:hidden" initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
              {sidebar('mobile')}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-line bg-white/85 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={() => setOpen(true)} aria-label={t('Menu')} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-white lg:hidden">
              <svg viewBox="0 0 24 24" className="h-5 w-5" {...navStroke}><path d="M4 7h16M4 12h16M4 17h10" /></svg>
            </button>
            <p className="truncate text-sm font-medium text-ink">{businessName}</p>
          </div>
          <div className="flex items-center gap-2">
            <LanguageToggle compact />
            <ThemeToggle />
            <div ref={menuRef} className="relative">
              <button type="button" onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-label={`${t('Account: ')}${user.name}`} className="grid h-9 w-9 place-items-center rounded-full bg-brand-600 text-sm font-semibold text-white">{initials}</button>
              <div className={`absolute right-0 top-11 z-50 w-56 rounded-2xl border border-line bg-white p-2 shadow-xl transition ${menu ? 'visible opacity-100' : 'invisible opacity-0'}`}>
                <p className="truncate px-3 pt-2 text-sm font-medium text-ink">{user.name}</p>
                <p className="truncate px-3 pb-2 text-xs capitalize text-muted">{user.username} · {user.role}</p>
                <Link to="/settings" className="block rounded-xl px-3 py-2 text-sm text-ink hover:bg-[#f0fdfa]">{t('Account & password')}</Link>
                <button type="button" onClick={onSignOut} className="block w-full rounded-xl px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50">{t('Sign out')}</button>
              </div>
            </div>
          </div>
        </header>
        <main className="px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
