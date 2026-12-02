'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Globe, Mic, Moon, Sparkles, Sun } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Button, Card, Input } from '@/components/ui/primitives';
import { createSupabaseBrowserClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { isDemoModeAllowed, setWorkspaceMode } from '@/lib/data/repository';

export default function LoginPage() {
  const router = useRouter();
  const { t, language, setLanguage, resolvedTheme, setTheme, showToast, refreshWorkspaceMode } = useApp();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [loading, setLoading] = useState(false);

  const supabaseAvailable = isSupabaseConfigured();
  const demoAllowed = isDemoModeAllowed();

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      showToast(t.auth.demoHint, 'info');
      return;
    }
    setLoading(true);
    try {
      const cleanEmail = email.trim();
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { data: { business_name: businessName || 'My Business' } },
        });
        if (error) throw error;
        showToast(t.auth.checkEmail, 'success');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) throw error;
        await supabase.rpc('bootstrap_user_workspace', {
          p_org_name: businessName || 'My Business',
          p_currency: 'EGP',
          p_language: language,
        });
        setWorkspaceMode('supabase');
        refreshWorkspaceMode();
        router.refresh();
        window.location.assign('/dashboard');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.auth.authError, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = () => {
    setWorkspaceMode('demo');
    refreshWorkspaceMode();
    router.push('/dashboard');
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-4 bg-background relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none opacity-40">
        <div className="absolute -top-32 start-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full bg-accent/10 blur-3xl" />
      </div>

      <div className="w-full max-w-md relative z-10 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center text-accent">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight">{t.appName}</h1>
              <p className="text-xs text-muted-foreground">{t.tagline}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}
              className="p-2 rounded-xl bg-surface-elevated text-xs font-medium flex items-center gap-1"
            >
              <Globe className="w-3.5 h-3.5" />
              {language === 'ar' ? 'EN' : 'عربي'}
            </button>
            <button
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              className="p-2 rounded-xl bg-surface-elevated text-muted-foreground"
            >
              {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <Card glass className="p-6 md:p-7 space-y-5">
          <div>
            <h2 className="text-xl font-bold">{t.auth.title}</h2>
            <p className="text-sm text-muted-foreground mt-1">{t.auth.subtitle}</p>
          </div>

          {supabaseAvailable && (
            <form onSubmit={handleAuth} className="space-y-3.5">
              {isSignUp && (
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                    {t.auth.businessName}
                  </label>
                  <Input
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder={t.auth.businessName}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  {t.auth.email}
                </label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@business.com"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  {t.auth.password}
                </label>
                <Input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>

              <Button type="submit" className="w-full" size="lg" disabled={loading}>
                {loading ? t.common.loading : isSignUp ? t.auth.signUp : t.auth.signIn}
              </Button>

              <button
                type="button"
                onClick={() => setIsSignUp(!isSignUp)}
                className="w-full text-center text-xs text-muted-foreground hover:text-foreground pt-1"
              >
                {isSignUp ? t.auth.switchToSignIn : t.auth.switchToSignUp}
              </button>
            </form>
          )}

          {demoAllowed ? (
            <div className="pt-2 border-t border-border space-y-2.5">
              <Button
                type="button"
                variant={supabaseAvailable ? 'secondary' : 'primary'}
                size="lg"
                className="w-full"
                onClick={handleDemo}
              >
                <Sparkles className="w-4 h-4" />
                {t.auth.tryDemo}
              </Button>
              <p className="text-[11px] text-muted-foreground text-center leading-relaxed">
                {t.auth.demoHint}
              </p>
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
