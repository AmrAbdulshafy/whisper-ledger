'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Check, CheckCircle2, History, Mic, Square, X, Zap } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { VoiceOrbOverlay } from '@/components/voice/VoiceOrbOverlay';
import { repository } from '@/lib/data/repository';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { Customer, Expense, Product, Sale } from '@/lib/data/types';
import { parseVoiceTranscript } from '@/lib/voice/parser';
import { stripExecuteTrigger, tryInstantClientParse } from '@/lib/voice/instant-parser';
import { ExtractedTransaction } from '@/lib/voice/types';
import {
  buildArabicFinalSummary,
  executeAgentPlan,
  isApprovalUtterance,
  isCancelUtterance,
} from '@/lib/voice/executor';

interface SpeechRec {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface VoiceHistoryItem {
  id: string;
  summary: string;
  status: 'done' | 'error';
  time: string;
}

const MAX_VOICE_SECONDS = 15;
const SILENCE_FINISH_MS = 1800;

function canExecuteSingle(tx: ExtractedTransaction): boolean {
  if (tx.intent === 'navigate') return Boolean(tx.targetRoute);
  if (
    tx.intent === 'query_summary' ||
    tx.intent === 'toggle_theme' ||
    tx.intent === 'change_language' ||
    tx.intent === 'update_settings' ||
    tx.intent === 'sync_data' ||
    tx.intent === 'void_last_sale' ||
    tx.intent === 'void_last_expense' ||
    tx.intent === 'void_sale' ||
    tx.intent === 'void_expense' ||
    tx.intent === 'update_expense'
  ) {
    return true;
  }
  if (tx.intent === 'sale') {
    return (tx.totalAmount ?? 0) > 0 || Boolean((tx.productName || '').trim() && (tx.quantity ?? 0) > 0);
  }
  if (tx.intent === 'expense') return (tx.totalAmount ?? 0) > 0;
  if (tx.intent === 'create_customer' || tx.intent === 'update_customer' || tx.intent === 'delete_customer') {
    return Boolean((tx.customerName || '').trim());
  }
  if (tx.intent === 'create_product' || tx.intent === 'update_product' || tx.intent === 'delete_product') {
    return Boolean((tx.productName || '').trim());
  }
  if (tx.intent === 'stock_addition' || tx.intent === 'stock_deduction' || tx.intent === 'stock_set') {
    return Boolean((tx.productName || '').trim()) && ((tx.quantity ?? 0) > 0 || (tx.targetStock ?? -1) >= 0);
  }
  return false;
}

function canAutoExecute(tx: ExtractedTransaction): boolean {
  const list = tx.actions && tx.actions.length > 0 ? tx.actions : [tx];
  return list.some(canExecuteSingle);
}

export function GlobalVoiceAssistant() {
  const router = useRouter();
  const pathname = usePathname();
  const {
    voiceLocale,
    isOnline,
    showToast,
    refreshWorkspaceMode,
    resolvedTheme,
    currency,
    setTheme,
    setLanguage,
    setCurrency,
    syncOfflineDrafts,
  } = useApp();

  const [armed, setArmed] = useState(false);
  const [orbOpen, setOrbOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [autoExecute, setAutoExecute] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const [volume, setVolume] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [statusLabel, setStatusLabel] = useState('اتكلم يا فندم، جن بيسمعك...');
  const [pendingTx, setPendingTx] = useState<ExtractedTransaction | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<VoiceHistoryItem[]>([]);

  const recRef = useRef<SpeechRec | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const secIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pulseDecayRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const vadRafRef = useRef<number | null>(null);
  const cooldownUntilRef = useRef(0);
  const armedRef = useRef(false);
  const listeningRef = useRef(false);
  const processingRef = useRef(false);
  const latestTextRef = useRef('');
  const startedAtRef = useRef(0);
  const pendingRef = useRef<ExtractedTransaction | null>(null);

  const productsCacheRef = useRef<Product[]>([]);
  const customersCacheRef = useRef<Customer[]>([]);
  const salesCacheRef = useRef<Sale[]>([]);
  const expensesCacheRef = useRef<Expense[]>([]);

  pendingRef.current = pendingTx;

  const preloadCatalog = () => {
    void Promise.all([
      repository.listProducts().then((p) => { productsCacheRef.current = p; }).catch(() => {}),
      repository.listCustomers().then((c) => { customersCacheRef.current = c; }).catch(() => {}),
      repository.listSales().then((s) => { salesCacheRef.current = s.filter((x) => x.status === 'active').slice(0, 6); }).catch(() => {}),
      repository.listExpenses().then((e) => { expensesCacheRef.current = e.filter((x) => x.status === 'active').slice(0, 6); }).catch(() => {}),
      fetch('/api/voice/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      }).catch(() => {}),
    ]);
  };

  useEffect(() => {
    preloadCatalog();
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      ? supabase
          .channel('wl-realtime-sync')
          .on('postgres_changes', { event: '*', schema: 'public' }, () => {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('wl-data-updated'));
            }
            preloadCatalog();
          })
          .subscribe()
      : null;

    // Auto-arm hands-free standby: immediately if mic permission already granted,
    // or on the user's first tap/keypress anywhere in the app.
    const tryAutoArm = () => {
      if (!armedRef.current) {
        void enableHandsFreeStandby(false);
      }
    };

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((status) => {
          if (status.state === 'granted') {
            tryAutoArm();
          } else if (status.state === 'prompt') {
            window.addEventListener('pointerdown', tryAutoArm, { once: true, passive: true });
            window.addEventListener('keydown', tryAutoArm, { once: true, passive: true });
          }
        })
        .catch(() => {
          window.addEventListener('pointerdown', tryAutoArm, { once: true, passive: true });
        });
    } else if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', tryAutoArm, { once: true, passive: true });
    }

    return () => {
      window.removeEventListener('pointerdown', tryAutoArm);
      window.removeEventListener('keydown', tryAutoArm);
      stopAllListening();
      if (channel && supabase) {
        void supabase.removeChannel(channel);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const approveAndRun = async (txToRun: ExtractedTransaction) => {
    setExecuting(true);
    try {
      const planRes = await executeAgentPlan({
        tx: txToRun,
        isOnline,
        products: productsCacheRef.current,
        navigate: (route) => router.push(route),
        ui: {
          resolvedTheme,
          setTheme,
          setLanguage,
          setCurrency,
          syncOfflineDrafts,
        },
      });
      const message = planRes.combinedMessageAr;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('wl-data-updated'));
      }
      preloadCatalog();
      void refreshWorkspaceMode();

      const now = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
      setDoneMsg(message);
      setPendingTx(null);
      setHistory((prev) => [{ id: crypto.randomUUID(), summary: message, status: 'done', time: now }, ...prev.slice(0, 7)]);
      showToast(message, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تنفيذ الأمر الصوتي';
      const now = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
      setHistory((prev) => [{ id: crypto.randomUUID(), summary: msg, status: 'error', time: now }, ...prev.slice(0, 7)]);
      showToast(msg, 'error');
    } finally {
      setExecuting(false);
    }
  };

  const handleUtterance = async (rawText: string) => {
    const { clean: triggerStripped } = stripExecuteTrigger(rawText);
    const clean = (triggerStripped || rawText)
      .replace(/^(يا\s*جن|ياجن|يا\s*چن|جن)\s+/i, '')
      .trim();

    if (!clean) {
      setOrbOpen(false);
      return;
    }

    if (isApprovalUtterance(clean) && pendingRef.current) {
      setOrbOpen(false);
      await approveAndRun(pendingRef.current);
      return;
    }
    if (isCancelUtterance(clean) && pendingRef.current) {
      setOrbOpen(false);
      setPendingTx(null);
      setDoneMsg('تم الإلغاء.');
      return;
    }

    // Ultra-fast (< 2ms) local parser for navigation & simple numeric sales/expenses
    const instant = tryInstantClientParse(clean);
    if (instant && autoExecute && canAutoExecute(instant)) {
      setOrbOpen(false);
      await approveAndRun(instant);
      return;
    }

    setProcessing(true);
    processingRef.current = true;
    setStatusLabel('جن بيفهم الأمر...');

    try {
      let parsedTx: ExtractedTransaction;
      if (isOnline) {
        const res = await fetch('/api/voice/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transcript: clean,
            context: {
              products: productsCacheRef.current.slice(0, 35).map((p) => ({
                name: p.name,
                price: p.sellingPrice,
                stock: p.currentStock,
              })),
              customers: customersCacheRef.current.slice(0, 35).map((c) => ({
                name: c.name,
                balance: c.outstandingBalance,
              })),
              recentSales: salesCacheRef.current.slice(0, 5).map((s) => ({
                customer: s.customerName,
                total: s.total,
                date: s.saleDate,
              })),
              recentExpenses: expensesCacheRef.current.slice(0, 5).map((e) => ({
                desc: e.description,
                amount: e.amount,
                category: e.category,
              })),
              currentPath: pathname,
              currency,
              theme: resolvedTheme,
            },
          }),
        });
        parsedTx = res.ok ? ((await res.json()) as ExtractedTransaction) : parseVoiceTranscript(clean);
      } else {
        parsedTx = parseVoiceTranscript(clean);
      }

      setOrbOpen(false);
      setProcessing(false);
      processingRef.current = false;

      if (parsedTx.intent === 'unknown' && (parsedTx.confidence ?? 0) < 0.3) {
        showToast(`لم أفهم الأمر: "${clean}"`, 'info');
        return;
      }

      if (parsedTx.intent === 'approve' && pendingRef.current) {
        await approveAndRun(pendingRef.current);
        return;
      }
      if (parsedTx.intent === 'cancel' && pendingRef.current) {
        setPendingTx(null);
        setDoneMsg('تم الإلغاء.');
        return;
      }

      if (autoExecute && canAutoExecute(parsedTx)) {
        await approveAndRun(parsedTx);
        return;
      }

      setPendingTx(parsedTx);
    } catch {
      setOrbOpen(false);
      setProcessing(false);
      processingRef.current = false;
      showToast('تعذر فهم الأمر الصوتي، جرب تاني', 'error');
    }
  };

  const finishListeningNow = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (secIntervalRef.current) {
      clearInterval(secIntervalRef.current);
      secIntervalRef.current = null;
    }
    try {
      recRef.current?.stop();
    } catch {}
  };

  const startOrbSession = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRec;
      webkitSpeechRecognition?: new () => SpeechRec;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      showToast('التعرف الصوتي غير مدعوم في هذا المتصفح — استخدم Chrome', 'error');
      armedRef.current = false;
      setArmed(false);
      return;
    }

    if (listeningRef.current || processingRef.current) return;

    const rec = new SR();
    rec.lang = voiceLocale || 'ar-EG';
    rec.continuous = true;
    rec.interimResults = true;

    latestTextRef.current = '';
    startedAtRef.current = Date.now();
    setTranscript('');
    setElapsedSec(0);
    setVolume(0.15);
    setStatusLabel('بيسمعك الآن... اتكلم بالعامية');
    setOrbOpen(true);
    setListening(true);
    listeningRef.current = true;

    if (secIntervalRef.current) clearInterval(secIntervalRef.current);
    secIntervalRef.current = setInterval(() => {
      const sec = Math.floor((Date.now() - startedAtRef.current) / 1000);
      setElapsedSec(sec);
      if (sec >= MAX_VOICE_SECONDS) {
        finishListeningNow();
      }
    }, 250);

    rec.onresult = (e) => {
      let txt = '';
      for (let i = 0; i < e.results.length; i++) {
        txt += e.results[i][0].transcript + ' ';
      }
      const combined = txt.trim();
      latestTextRef.current = combined;
      setTranscript(combined);

      // Pulse orb animation with speech activity
      setVolume(0.75 + Math.random() * 0.25);
      if (pulseDecayRef.current) clearTimeout(pulseDecayRef.current);
      pulseDecayRef.current = setTimeout(() => setVolume(0.18), 220);

      const { hasTrigger } = stripExecuteTrigger(combined);
      if (hasTrigger) {
        finishListeningNow();
        return;
      }

      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = setTimeout(() => {
        finishListeningNow();
      }, SILENCE_FINISH_MS);
    };

    rec.onerror = (e) => {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (secIntervalRef.current) clearInterval(secIntervalRef.current);
      listeningRef.current = false;
      setListening(false);
      setVolume(0);
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        armedRef.current = false;
        setArmed(false);
        setOrbOpen(false);
        showToast('من فضلك اسمح باستخدام الميكروفون من المتصفح', 'error');
      } else if (e.error === 'no-speech') {
        setOrbOpen(false);
      }
    };

    rec.onend = () => {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (secIntervalRef.current) clearInterval(secIntervalRef.current);
      listeningRef.current = false;
      setListening(false);
      setVolume(0);
      cooldownUntilRef.current = Date.now() + 900;

      const finalCmd = latestTextRef.current.trim();
      latestTextRef.current = '';
      if (finalCmd && armedRef.current) {
        void handleUtterance(finalCmd);
      } else {
        setOrbOpen(false);
      }
    };

    recRef.current = rec;
    try {
      rec.start();
    } catch {
      listeningRef.current = false;
      setListening(false);
      setOrbOpen(false);
    }
  };

  const startStandbyVadLoop = () => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    if (vadRafRef.current) cancelAnimationFrame(vadRafRef.current);
    const buffer = new Uint8Array(analyser.fftSize);
    let speechFrames = 0;

    const tick = () => {
      if (!armedRef.current) return;
      analyser.getByteTimeDomainData(buffer);
      let sum = 0;
      for (let i = 0; i < buffer.length; i++) {
        const v = (buffer[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / buffer.length);

      if (listeningRef.current) {
        const norm = Math.min(1, rms * 5.2);
        setVolume((prev) => prev * 0.55 + norm * 0.45);
        speechFrames = 0;
      } else if (!processingRef.current && Date.now() > cooldownUntilRef.current) {
        if (rms > 0.024) {
          speechFrames += 1;
          if (speechFrames >= 2) {
            speechFrames = 0;
            startOrbSession();
          }
        } else {
          speechFrames = 0;
        }
      }

      vadRafRef.current = requestAnimationFrame(tick);
    };

    vadRafRef.current = requestAnimationFrame(tick);
  };

  const enableHandsFreeStandby = async (openOrbNow: boolean) => {
    if (armedRef.current) {
      if (openOrbNow) startOrbSession();
      return;
    }
    try {
      preloadCatalog();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      armedRef.current = true;
      setArmed(true);
      setDoneMsg(null);
      startStandbyVadLoop();

      if (openOrbNow) {
        startOrbSession();
      }
    } catch {
      // Permission denied or unavailable; user can tap mic button manually
    }
  };

  const stopAllListening = () => {
    armedRef.current = false;
    listeningRef.current = false;
    processingRef.current = false;
    setArmed(false);
    setListening(false);
    setOrbOpen(false);
    setProcessing(false);
    setVolume(0);
    if (vadRafRef.current) cancelAnimationFrame(vadRafRef.current);
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    if (secIntervalRef.current) clearInterval(secIntervalRef.current);
    if (pulseDecayRef.current) clearTimeout(pulseDecayRef.current);
    try {
      recRef.current?.abort();
    } catch {}
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    analyserRef.current = null;
  };

  const toggleGlobalMic = () => {
    if (orbOpen || listeningRef.current) {
      // Close orb back to sleep standby without disabling hands-free mode
      finishListeningNow();
    } else if (armedRef.current) {
      startOrbSession();
    } else {
      preloadCatalog();
      void enableHandsFreeStandby(true);
    }
  };

  return (
    <>
      {/* Full-screen 3D Animated Orb when actively listening/processing */}
      <VoiceOrbOverlay
        visible={orbOpen}
        listening={listening}
        processing={processing}
        volume={volume}
        elapsedSec={elapsedSec}
        maxSec={MAX_VOICE_SECONDS}
        statusLabel={statusLabel}
        transcript={transcript}
        onFinishNow={finishListeningNow}
        onClose={() => {
          cooldownUntilRef.current = Date.now() + 900;
          finishListeningNow();
          setOrbOpen(false);
        }}
        onToggleHistory={() => {
          setShowHistory((v) => !v);
          finishListeningNow();
          setOrbOpen(false);
        }}
      />

      {/* Floating Bottom Corner Dock */}
      <div className="fixed bottom-20 md:bottom-6 end-4 z-40 flex flex-col items-end gap-2">
        {pendingTx ? (
          <Card glass className="w-[88vw] sm:w-[360px] p-3.5 space-y-2.5 shadow-2xl border border-border">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-foreground">تأكيد التنفيذ</span>
              <Badge tone="accent">{pendingTx.intent}</Badge>
            </div>
            <div className="text-xs font-bold text-foreground">{buildArabicFinalSummary(pendingTx)}</div>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={() => void approveAndRun(pendingTx)} disabled={executing}>
                <Check className="w-3.5 h-3.5" />
                موافق وتنفيذ
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setPendingTx(null)}>
                إلغاء
              </Button>
            </div>
          </Card>
        ) : null}

        {showHistory ? (
          <Card glass className="w-[88vw] sm:w-[360px] p-3.5 space-y-2.5 shadow-2xl border border-border">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-foreground">سجل أوامر جن</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAutoExecute((v) => !v)}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold flex items-center gap-1 ${
                    autoExecute ? 'bg-accent text-accent-foreground' : 'bg-surface-elevated text-muted-foreground'
                  }`}
                >
                  <Zap className="w-3 h-3" />
                  {autoExecute ? 'تنفيذ فوري' : 'بموافقة'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowHistory(false)}
                  className="p-1 rounded-lg text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            {doneMsg ? (
              <div className="p-2 rounded-lg bg-surface-elevated text-xs font-semibold flex items-center gap-1.5 text-foreground">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{doneMsg}</span>
              </div>
            ) : null}
            <div className="space-y-1 max-h-36 overflow-y-auto">
              {history.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">لا توجد أوامر منفذة بعد.</p>
              ) : (
                history.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded-lg bg-surface-elevated">
                    <span className={item.status === 'done' ? 'text-foreground truncate' : 'text-red-400 truncate'}>
                      {item.summary}
                    </span>
                    <span className="text-[10px] text-muted-foreground shrink-0">{item.time}</span>
                  </div>
                ))
              )}
            </div>
          </Card>
        ) : null}

        <div className="flex items-center gap-2">
          {armed && !orbOpen ? (
            <div className="px-3 py-1.5 rounded-full bg-surface border border-border shadow-md text-[11px] font-semibold text-foreground flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-zinc-900 dark:bg-white animate-pulse" />
              <span>وضع السكون — اتكلم للتشغيل</span>
              <button
                type="button"
                onClick={stopAllListening}
                title="إيقاف الاستماع التلقائي"
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            title="سجل الأوامر الصوتية"
            className="w-10 h-10 rounded-full bg-surface border border-border text-foreground shadow-md flex items-center justify-center hover:scale-105 transition-transform"
          >
            <History className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleGlobalMic}
            title={orbOpen || listening ? 'إيقاف المايك' : 'تشغيل جن الصوتي'}
            className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-all ${
              orbOpen || listening
                ? 'bg-red-500 text-white animate-pulse'
                : 'bg-accent text-accent-foreground hover:scale-105'
            }`}
          >
            {orbOpen || listening ? <Square className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>
        </div>
      </div>
    </>
  );
}
