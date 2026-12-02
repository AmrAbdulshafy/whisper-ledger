'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeftRight,
  BarChart3,
  Cloud,
  Globe,
  Home,
  LogOut,
  Menu,
  Mic,
  Moon,
  Package,
  Receipt,
  RefreshCw,
  Settings,
  ShoppingBag,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../providers/app-provider';
import { Badge } from '../ui/primitives';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { clearSupabaseContextCache } from '@/lib/data/repository';
import { GlobalVoiceAssistant } from '../voice/GlobalVoiceAssistant';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    t,
    language,
    setLanguage,
    resolvedTheme,
    setTheme,
    isOnline,
    workspaceMode,
    businessName,
    offlineDraftsCount,
    syncOfflineDrafts,
    refreshWorkspaceMode,
  } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      await syncOfflineDrafts();
    } finally {
      setIsSyncing(false);
    }
  };

  const navItems = [
    { href: '/dashboard', label: t.nav.dashboard, icon: Home },
    { href: '/voice', label: t.nav.voice, icon: Mic },
    { href: '/sales', label: t.nav.sales, icon: ShoppingBag },
    { href: '/products', label: t.nav.products, icon: Package },
    { href: '/customers', label: t.nav.customers, icon: Users },
    { href: '/movements', label: t.nav.movements, icon: ArrowLeftRight },
    { href: '/expenses', label: t.nav.expenses, icon: Receipt },
    { href: '/ledger', label: t.nav.ledger, icon: ArrowLeftRight },
    { href: '/reports', label: t.nav.reports, icon: BarChart3 },
    { href: '/settings', label: t.nav.settings, icon: Settings },
  ];

  useEffect(() => {
    ['/dashboard', '/voice', '/sales', '/products', '/customers', '/movements', '/expenses', '/ledger', '/reports', '/settings'].forEach(
      (route) => router.prefetch(route)
    );
  }, [router]);

  const handleSignOut = async () => {
    clearSupabaseContextCache();
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
    localStorage.removeItem('whisper_ledger_mode');
    refreshWorkspaceMode();
    router.push('/login');
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-e border-border bg-surface z-30">
        <div className="h-16 px-5 flex items-center justify-between border-b border-border">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-accent/15 border border-accent/30 flex items-center justify-center text-accent">
              <Mic className="w-4 h-4" />
            </div>
            <span className="font-bold text-base tracking-tight">{t.appName}</span>
          </Link>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-accent/15 text-accent border border-accent/20'
                    : 'text-muted-foreground hover:text-foreground hover:bg-surface-elevated/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-border space-y-2">
          <div className="flex items-center justify-between px-2">
            <button
              onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}
              className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground px-2 py-1.5 rounded-lg hover:bg-surface-elevated"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{language === 'ar' ? 'English' : 'العربية'}</span>
            </button>
            <button
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle theme"
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-elevated"
            >
              {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.nav.signOut}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:ps-64 flex flex-col min-h-screen">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-14 px-4 md:px-8 flex items-center justify-between border-b border-border glass-panel">
          <div className="flex items-center gap-2 md:hidden">
            <div className="w-7 h-7 rounded-lg bg-accent/15 flex items-center justify-center text-accent">
              <Mic className="w-4 h-4" />
            </div>
            <span className="font-bold text-sm">{t.appName}</span>
          </div>

          <div className="hidden md:flex items-center gap-2">
            {workspaceMode === 'demo' ? (
              <Badge tone="accent">{t.common.demoBadge}</Badge>
            ) : (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs font-medium text-emerald-400">
                <Cloud className="w-3.5 h-3.5" />
                <span>{businessName || 'Cloud'}</span>
              </div>
            )}
            {offlineDraftsCount > 0 && (
              <button
                type="button"
                onClick={handleManualSync}
                disabled={isSyncing}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-medium hover:bg-amber-500/25 transition-all"
                title="Sync offline transactions to cloud"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>
                  {offlineDraftsCount} {language === 'ar' ? 'معاملة غير متزامنة' : 'offline drafts'}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {offlineDraftsCount > 0 && (
              <button
                type="button"
                onClick={handleManualSync}
                disabled={isSyncing}
                className="md:hidden flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-medium"
                title="Sync offline transactions"
              >
                <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{offlineDraftsCount}</span>
              </button>
            )}
            {workspaceMode === 'demo' ? (
              <span className="md:hidden">
                <Badge tone="accent">{t.common.demoBadge}</Badge>
              </span>
            ) : (
              <span className="md:hidden flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-400 text-[11px] font-medium">
                <Cloud className="w-3 h-3" />
                <span className="truncate max-w-[80px]">{businessName || 'Cloud'}</span>
              </span>
            )}
            <button
              onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}
              className="md:hidden px-2.5 py-1 rounded-lg bg-surface-elevated text-xs font-medium"
            >
              {language === 'ar' ? 'EN' : 'عربي'}
            </button>
            <button
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              className="md:hidden p-1.5 rounded-lg bg-surface-elevated text-muted-foreground"
              aria-label="Toggle theme"
            >
              {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {!isOnline && (
          <div className="bg-amber-500/15 border-b border-amber-500/25 px-4 py-2 text-xs text-amber-300 flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5" />
            <span>{t.common.offlineBanner}</span>
          </div>
        )}

        <main className="flex-1 p-4 md:p-8 pb-28 md:pb-10 max-w-6xl w-full mx-auto">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.12, ease: 'easeOut' }}
          >
            {children}
          </motion.div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border glass-panel safe-bottom">
        <div className="grid grid-cols-5 items-center h-16 px-2">
          <Link
            href="/dashboard"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              pathname === '/dashboard' ? 'text-accent' : 'text-muted-foreground'
            }`}
          >
            <Home className="w-5 h-5" />
            <span>{t.nav.home}</span>
          </Link>

          <Link
            href="/sales"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              pathname.startsWith('/sales') ? 'text-accent' : 'text-muted-foreground'
            }`}
          >
            <ShoppingBag className="w-5 h-5" />
            <span>{t.nav.sales}</span>
          </Link>

          <div className="flex items-center justify-center -mt-6">
            <Link
              href="/voice"
              aria-label={t.nav.voice}
              className="w-14 h-14 rounded-full bg-accent text-accent-foreground shadow-glow-accent flex items-center justify-center active:scale-95 transition-transform"
            >
              <Mic className="w-6 h-6" />
            </Link>
          </div>

          <Link
            href="/products"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              pathname.startsWith('/products') ? 'text-accent' : 'text-muted-foreground'
            }`}
          >
            <Package className="w-5 h-5" />
            <span>{t.nav.inventory}</span>
          </Link>

          <button
            onClick={() => setMoreOpen(true)}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground"
          >
            <Menu className="w-5 h-5" />
            <span>{t.nav.more}</span>
          </button>
        </div>
      </nav>

      {/* Mobile More Drawer */}
      {moreOpen && (
        <div className="md:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex items-end">
          <div className="w-full rounded-t-3xl bg-surface border-t border-border p-5 space-y-3 safe-bottom">
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold text-base">{t.nav.more}</span>
              <button
                onClick={() => setMoreOpen(false)}
                className="p-1.5 rounded-lg bg-surface-elevated"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { href: '/customers', label: t.nav.customers, icon: Users },
                { href: '/expenses', label: t.nav.expenses, icon: Receipt },
                { href: '/ledger', label: t.nav.ledger, icon: ArrowLeftRight },
                { href: '/movements', label: t.nav.movements, icon: Package },
                { href: '/reports', label: t.nav.reports, icon: BarChart3 },
                { href: '/settings', label: t.nav.settings, icon: Settings },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-2.5 p-3.5 rounded-xl bg-surface-elevated text-sm font-medium"
                  >
                    <Icon className="w-4 h-4 text-accent" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
            <button
              onClick={handleSignOut}
              className="w-full flex items-center justify-center gap-2 p-3 rounded-xl bg-red-500/10 text-red-400 text-sm font-medium mt-2"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.nav.signOut}</span>
            </button>
          </div>
        </div>
      )}
      <GlobalVoiceAssistant />
    </div>
  );
}
