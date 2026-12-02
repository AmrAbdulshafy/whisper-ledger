'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, CheckCircle2, Mic, Square, X, Zap } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { repository } from '@/lib/data/repository';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { Customer, Product } from '@/lib/data/types';
import { parseVoiceTranscript } from '@/lib/voice/parser';
import { stripExecuteTrigger, tryInstantClientParse } from '@/lib/voice/instant-parser';
import { ExtractedTransaction } from '@/lib/voice/types';
import {
  buildArabicFinalSummary,
  executeVoiceTransaction,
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

function canAutoExecute(tx: ExtractedTransaction): boolean {
  if (tx.intent === 'sale') {
    const qty = tx.quantity ?? 1;
    const total = tx.totalAmount ?? (tx.unitPrice ? qty * tx.unitPrice : 0);
    return total > 0;
  }
  if (tx.intent === 'expense') return (tx.totalAmount ?? 0) > 0;
  if (tx.intent === 'create_customer') return Boolean((tx.customerName || '').trim());
  if (tx.intent === 'create_product') return Boolean((tx.productName || '').trim());
  if (tx.intent === 'stock_addition') return Boolean((tx.productName || '').trim()) && (tx.quantity ?? 0) > 0;
  return false;
}

export function GlobalVoiceAssistant() {
  const router = useRouter();
  const { voiceLocale, isOnline, showToast, refreshWorkspaceMode } = useApp();
  const [open, setOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [autoExecute, setAutoExecute] = useState(true);
  const [transcript, setTranscript] = useState('');
  const [pendingTx, setPendingTx] = useState<ExtractedTransaction | null>(null);
  const [activeCard, setActiveCard] = useState<ExtractedTransaction | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<VoiceHistoryItem[]>([]);

  const recRef = useRef<SpeechRec | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepOpenRef = useRef(false);
  const speechBufferRef = useRef('');
  const pendingCmdRef = useRef('');
  const finalizeModeRef = useRef<'none' | 'trigger' | 'silence' | 'manual'>('none');
  const pendingRef = useRef<ExtractedTransaction | null>(null);
  const productsCacheRef = useRef<Product[]>([]);
  const customersCacheRef = useRef<Customer[]>([]);
  pendingRef.current = pendingTx;

  const preloadCatalog = () => {
    void Promise.all([
      repository.listProducts().then((p) => { productsCacheRef.current = p; }).catch(() => {}),
      repository.listCustomers().then((c) => { customersCacheRef.current = c; }).catch(() => {}),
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

    return () => {
      keepOpenRef.current = false;
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      recRef.current?.abort();
      if (channel && supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, []);

  const resumeIfKeepOpen = () => {
    if (keepOpenRef.current) {
      setTimeout(() => {
        if (keepOpenRef.current) startContinuousListen();
      }, 120);
    }
  };

  const approveAndRun = async (txToRun: ExtractedTransaction) => {
    setExecuting(true);
    setActiveCard(txToRun);
    try {
      const res = await executeVoiceTransaction({
        tx: txToRun,
        products: productsCacheRef.current,
        isOnline,
      });
      setDoneMsg(res.messageAr);
      setPendingTx(null);
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          summary: buildArabicFinalSummary(txToRun),
          status: 'done',
          time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        },
        ...prev.slice(0, 4),
      ]);
      showToast(res.messageAr, 'success');
      // Real-time UI sync across open views
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('wl-data-updated'));
      }
      refreshWorkspaceMode();
      router.refresh();
      preloadCatalog();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تنفيذ العملية';
      showToast(msg, 'error');
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          summary: `${buildArabicFinalSummary(txToRun)} — ${msg}`,
          status: 'error',
          time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        },
        ...prev.slice(0, 4),
      ]);
    } finally {
      setExecuting(false);
      resumeIfKeepOpen();
    }
  };

  const handleUtterance = async (text: string) => {
    const clean = text.trim();
    if (!clean) {
      resumeIfKeepOpen();
      return;
    }

    if (pendingRef.current) {
      if (isApprovalUtterance(clean)) {
        await approveAndRun(pendingRef.current);
        return;
      }
      if (isCancelUtterance(clean)) {
        setPendingTx(null);
        setActiveCard(null);
        setDoneMsg('تم الإلغاء.');
        resumeIfKeepOpen();
        return;
      }
    }

    setProcessing(true);
    setDoneMsg(null);
    try {
      // Sub-second (< 2ms) local fast-path before hitting network AI
      let parsedTx: ExtractedTransaction | null = tryInstantClientParse(clean);
      if (!parsedTx) {
        if (isOnline) {
          const res = await fetch('/api/voice/extract', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              transcript: clean,
              context: {
                productNames: productsCacheRef.current.slice(0, 35).map((p) => p.name),
                customerNames: customersCacheRef.current.slice(0, 35).map((c) => c.name),
              },
            }),
          });
          parsedTx = res.ok ? ((await res.json()) as ExtractedTransaction) : parseVoiceTranscript(clean);
        } else {
          parsedTx = parseVoiceTranscript(clean);
        }
      }

      setActiveCard(parsedTx);

      if (parsedTx.intent === 'navigate' && parsedTx.targetRoute) {
        const msg = parsedTx.actionSummaryAr || 'تم الفتح';
        setDoneMsg(msg);
        setPendingTx(null);
        router.push(parsedTx.targetRoute);
        resumeIfKeepOpen();
        return;
      }

      if (parsedTx.intent === 'approve' && pendingRef.current) {
        await approveAndRun(pendingRef.current);
        return;
      }

      if (parsedTx.intent === 'cancel') {
        setPendingTx(null);
        setActiveCard(null);
        setDoneMsg('تم الإلغاء.');
        resumeIfKeepOpen();
        return;
      }

      if (autoExecute && canAutoExecute(parsedTx)) {
        await approveAndRun(parsedTx);
        return;
      }

      setPendingTx(parsedTx);
      resumeIfKeepOpen();
    } catch {
      showToast('تعذر فهم الأمر الصوتي', 'error');
      resumeIfKeepOpen();
    } finally {
      setProcessing(false);
    }
  };

  const startContinuousListen = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRec;
      webkitSpeechRecognition?: new () => SpeechRec;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      showToast('التعرف الصوتي غير مدعوم في هذا المتصفح', 'error');
      keepOpenRef.current = false;
      return;
    }
    setOpen(true);
    const rec = new SR();
    rec.lang = voiceLocale || 'ar-EG';
    rec.continuous = true;
    rec.interimResults = true;
    let latest = speechBufferRef.current;

    const scheduleThreeSecondSilence = () => {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = setTimeout(() => {
        finalizeModeRef.current = 'silence';
        pendingCmdRef.current = latest || speechBufferRef.current;
        try {
          recRef.current?.stop();
        } catch {}
      }, 3000);
    };

    rec.onresult = (e) => {
      let sessionTxt = '';
      for (let i = 0; i < e.results.length; i++) {
        sessionTxt += e.results[i][0].transcript + ' ';
      }
      const combined = [speechBufferRef.current, sessionTxt.trim()].filter(Boolean).join(' ').trim();
      latest = combined;
      setTranscript(combined);

      const { clean, hasTrigger } = stripExecuteTrigger(combined);
      if (hasTrigger) {
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        finalizeModeRef.current = 'trigger';
        pendingCmdRef.current = clean;
        try {
          rec.stop();
        } catch {}
        return;
      }

      scheduleThreeSecondSilence();
    };

    rec.onerror = (e) => {
      setListening(false);
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        keepOpenRef.current = false;
      } else if (finalizeModeRef.current === 'none' && keepOpenRef.current) {
        speechBufferRef.current = latest || speechBufferRef.current;
        setTimeout(() => {
          if (keepOpenRef.current) startContinuousListen();
        }, 40);
      }
    };

    rec.onend = () => {
      setListening(false);
      if (finalizeModeRef.current === 'trigger' || finalizeModeRef.current === 'silence') {
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        const cmd = (pendingCmdRef.current || latest || speechBufferRef.current).trim();
        speechBufferRef.current = '';
        pendingCmdRef.current = '';
        finalizeModeRef.current = 'none';
        if (cmd) {
          void handleUtterance(cmd);
        } else {
          resumeIfKeepOpen();
        }
        return;
      }

      if (finalizeModeRef.current === 'manual') {
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        speechBufferRef.current = '';
        pendingCmdRef.current = '';
        finalizeModeRef.current = 'none';
        return;
      }

      // Premature browser onend during a mid-sentence pause: keep buffer & 3s timer alive
      speechBufferRef.current = latest || speechBufferRef.current;
      if (keepOpenRef.current) {
        setTimeout(() => {
          if (keepOpenRef.current) startContinuousListen();
        }, 20);
      }
    };
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  const stopAllListening = () => {
    keepOpenRef.current = false;
    finalizeModeRef.current = 'manual';
    speechBufferRef.current = '';
    pendingCmdRef.current = '';
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    recRef.current?.abort();
    setListening(false);
  };

  const toggleGlobalMic = () => {
    if (keepOpenRef.current || listening) {
      stopAllListening();
    } else {
      preloadCatalog();
      keepOpenRef.current = true;
      speechBufferRef.current = '';
      pendingCmdRef.current = '';
      finalizeModeRef.current = 'none';
      setDoneMsg(null);
      startContinuousListen();
    }
  };

  return (
    <div className="fixed bottom-20 md:bottom-6 end-4 z-40 flex flex-col items-end gap-2">
      {open ? (
        <Card glass className="w-[92vw] sm:w-[420px] p-4 space-y-3 shadow-2xl border border-accent/30">
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full ${listening ? 'bg-red-500 animate-ping' : 'bg-emerald-500'}`} />
              <span className="text-xs font-bold text-foreground">
                شاشة الفويس المباشرة {listening ? '• يسمع الآن' : ''}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAutoExecute((v) => !v)}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold flex items-center gap-1 ${
                  autoExecute ? 'bg-emerald-500/15 text-emerald-400' : 'bg-surface-elevated text-muted-foreground'
                }`}
              >
                <Zap className="w-3 h-3" />
                {autoExecute ? 'تنفيذ فوري' : 'بموافقة'}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopAllListening();
                  setOpen(false);
                }}
                className="p-1 rounded-lg text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Live Speech Box */}
          <div className="p-3 rounded-xl bg-surface-elevated space-y-1">
            <div className="text-[10px] text-muted-foreground">الكلام الملتقط:</div>
            <div className="text-xs font-medium text-foreground min-h-[1.25rem]">
              {transcript ? `“${transcript}”` : 'اتكلم براحتك بالعامية — قل «نفذ» للتنفيذ الفوري أو اسكت 3 ثواني...'}
            </div>
          </div>

          {/* Live Action Card */}
          {processing || executing ? (
            <div className="p-2.5 rounded-xl bg-accent/10 text-accent text-xs font-semibold">
              {executing ? 'جارٍ التسجيل والمزامنة الفورية...' : 'جارٍ الفهم...'}
            </div>
          ) : activeCard ? (
            <div className="p-3 rounded-xl bg-accent/10 border border-accent/25 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-accent">المطلوب تنفيذه</span>
                <Badge tone="accent">{activeCard.intent}</Badge>
              </div>
              <div className="text-xs font-bold text-foreground">
                {buildArabicFinalSummary(activeCard)}
              </div>
              {pendingTx ? (
                <div className="flex items-center gap-2 pt-1">
                  <Button size="sm" onClick={() => void approveAndRun(pendingTx)} disabled={executing}>
                    <Check className="w-3.5 h-3.5" />
                    موافق وتنفيذ
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => { setPendingTx(null); setActiveCard(null); }}>
                    إلغاء
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          {doneMsg ? (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 text-xs font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{doneMsg}</span>
            </div>
          ) : null}

          {/* Recent Voice Actions Screen Log */}
          {history.length > 0 ? (
            <div className="border-t border-border pt-2 space-y-1.5">
              <div className="text-[10px] font-semibold text-muted-foreground">سجل التنفيذ اللحظي:</div>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {history.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded-lg bg-surface-elevated">
                    <span className={item.status === 'done' ? 'text-foreground truncate' : 'text-red-400 truncate'}>
                      {item.summary}
                    </span>
                    <span className="text-[10px] text-muted-foreground shrink-0">{item.time}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </Card>
      ) : null}

      <button
        type="button"
        onClick={toggleGlobalMic}
        title={listening || keepOpenRef.current ? 'إيقاف المايك' : 'تشغيل شاشة الفويس المستمرة'}
        className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-all ${
          listening || keepOpenRef.current
            ? 'bg-red-500 text-white animate-pulse'
            : 'bg-accent text-accent-foreground hover:scale-105'
        }`}
      >
        {listening || keepOpenRef.current ? <Square className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
      </button>
    </div>
  );
}
