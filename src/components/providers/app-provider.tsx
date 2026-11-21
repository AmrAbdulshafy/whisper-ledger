'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getDictionary, Language, ThemeMode, TranslationDictionary, VoiceLocale } from '@/lib/i18n';
import { getWorkspaceMode, WorkspaceMode } from '@/lib/data/repository';

interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface AppContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: TranslationDictionary;
  dir: 'rtl' | 'ltr';
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  resolvedTheme: 'dark' | 'light';
  voiceLocale: VoiceLocale;
  setVoiceLocale: (locale: VoiceLocale) => void;
  currency: string;
  setCurrency: (currency: string) => void;
  isOnline: boolean;
  workspaceMode: WorkspaceMode;
  refreshWorkspaceMode: () => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  formatMoney: (amount: number) => string;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('ar');
  const [theme, setThemeState] = useState<ThemeMode>('dark');
  const [resolvedTheme, setResolvedTheme] = useState<'dark' | 'light'>('dark');
  const [voiceLocale, setVoiceLocaleState] = useState<VoiceLocale>('ar-EG');
  const [currency, setCurrencyState] = useState<string>('EGP');
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('demo');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const savedLang = localStorage.getItem('wl_language') as Language | null;
    if (savedLang === 'ar' || savedLang === 'en') setLanguageState(savedLang);

    const savedTheme = localStorage.getItem('wl_theme') as ThemeMode | null;
    if (savedTheme === 'dark' || savedTheme === 'light' || savedTheme === 'system') {
      setThemeState(savedTheme);
    }

    const savedVoice = localStorage.getItem('wl_voice_locale') as VoiceLocale | null;
    if (savedVoice === 'ar-EG' || savedVoice === 'ar-SA' || savedVoice === 'en-US') {
      setVoiceLocaleState(savedVoice);
    }

    const savedCurrency = localStorage.getItem('wl_currency');
    if (savedCurrency) setCurrencyState(savedCurrency);

    setWorkspaceMode(getWorkspaceMode());
    setIsOnline(navigator.onLine);

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    const applyTheme = () => {
      const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const next: 'dark' | 'light' =
        theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
      setResolvedTheme(next);
      document.documentElement.classList.toggle('dark', next === 'dark');
    };
    applyTheme();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', applyTheme);
    return () => mq.removeEventListener('change', applyTheme);
  }, [theme]);

  useEffect(() => {
    const dir = language === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
    document.documentElement.dir = dir;
  }, [language]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('wl_language', lang);
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    localStorage.setItem('wl_theme', next);
  }, []);

  const setVoiceLocale = useCallback((locale: VoiceLocale) => {
    setVoiceLocaleState(locale);
    localStorage.setItem('wl_voice_locale', locale);
  }, []);

  const setCurrency = useCallback((curr: string) => {
    setCurrencyState(curr);
    localStorage.setItem('wl_currency', curr);
  }, []);

  const refreshWorkspaceMode = useCallback(() => {
    setWorkspaceMode(getWorkspaceMode());
  }, []);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      const id = crypto.randomUUID();
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3600);
    },
    []
  );

  const t = useMemo(() => getDictionary(language), [language]);
  const dir = language === 'ar' ? 'rtl' : 'ltr';

  const formatMoney = useCallback(
    (amount: number) => {
      const formatted = new Intl.NumberFormat(language === 'ar' ? 'ar-EG' : 'en-US', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }).format(amount);
      return `${formatted} ${currency === 'EGP' ? t.common.currency : currency}`;
    },
    [language, currency, t.common.currency]
  );

  return (
    <AppContext.Provider
      value={{
        language,
        setLanguage,
        t,
        dir,
        theme,
        setTheme,
        resolvedTheme,
        voiceLocale,
        setVoiceLocale,
        currency,
        setCurrency,
        isOnline,
        workspaceMode,
        refreshWorkspaceMode,
        showToast,
        formatMoney,
      }}
    >
      {children}
      <div className="fixed bottom-24 md:bottom-6 end-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-xl px-4 py-3 text-sm font-medium shadow-lg border backdrop-blur-md transition-all ${
              toast.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                : toast.type === 'error'
                ? 'bg-red-500/15 border-red-500/30 text-red-400'
                : 'glass-panel text-foreground'
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
