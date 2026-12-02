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
import { ExtractedTransaction } from '@/lib/voice/types';
import {
  buildArabicFinalSummary,
  executeAgentPlan,
  isApprovalUtterance,
  isCancelUtterance,
} from '@/lib/voice/executor';

interface VoiceHistoryItem {
  id: string;
  summary: string;
  status: 'done' | 'error';
  time: string;
}

const MAX_VOICE_SECONDS = 15;
const SILENCE_FINISH_MS = 1800;
const SPEECH_RMS_THRESHOLD = 0.012;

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

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (const m of candidates) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function GlobalVoiceAssistant() {
  const router = useRouter();
  const pathname = usePathname();
  const {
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
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [autoExecute, setAutoExecute] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const [volume, setVolume] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [statusLabel, setStatusLabel] = useState('اتكلم يا فندم، جن بيسمعك...');
  const [pendingTx, setPendingTx] = useState<ExtractedTransaction | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<VoiceHistoryItem[]>([]);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const rafRef = useRef<number | null>(null);
  const secIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const armedRef = useRef(false);
  const recordingRef = useRef(false);
  const processingRef = useRef(false);
  const hasSpokenRef = useRef(false);
  const lastVoiceAtRef = useRef(0);
  const recordStartedAtRef = useRef(0);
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

    return () => {
      disarmMic();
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

  const processRecordedAudio = async (blob: Blob, mimeType: string) => {
    if (blob.size < 1800 || !hasSpokenRef.current) {
      // Pure silence or tiny click — close orb silently and stay armed
      setOrbOpen(false);
      setProcessing(false);
      processingRef.current = false;
      return;
    }

    setProcessing(true);
    processingRef.current = true;
    setStatusLabel('جن بيفهم الأمر...');

    try {
      const audioBase64 = await blobToBase64(blob);
      const res = await fetch('/api/voice/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          audioMimeType: mimeType || 'audio/webm',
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

      // Hide the center orb as soon as AI finishes listening/parsing
      setOrbOpen(false);
      setProcessing(false);
      processingRef.current = false;

      if (!res.ok) {
        showToast('تعذر تحليل الصوت، جرب تاني', 'error');
        return;
      }

      const parsedTx = (await res.json()) as ExtractedTransaction;
      const heard = (parsedTx.rawTranscript || '').trim();

      if (parsedTx.intent === 'unknown' && (parsedTx.confidence ?? 0) < 0.3) {
        if (heard) {
          showToast(`لم أفهم الأمر: "${heard}"`, 'info');
        }
        return;
      }

      if ((parsedTx.intent === 'approve' || isApprovalUtterance(heard)) && pendingRef.current) {
        await approveAndRun(pendingRef.current);
        return;
      }

      if ((parsedTx.intent === 'cancel' || isCancelUtterance(heard)) && pendingRef.current) {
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
      showToast('حصلت مشكلة في الشبكة، جرب تاني', 'error');
    }
  };

  const stopRecordingAndSend = () => {
    if (!recordingRef.current) return;
    recordingRef.current = false;
    setRecording(false);
    if (secIntervalRef.current) {
      clearInterval(secIntervalRef.current);
      secIntervalRef.current = null;
    }
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {}
    }
  };

  const startActiveRecording = () => {
    const stream = streamRef.current;
    if (!stream || recordingRef.current || processingRef.current || !armedRef.current) return;

    const mimeType = pickSupportedAudioMime();
    let rec: MediaRecorder;
    try {
      rec = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 16000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 16000 });
    } catch {
      try {
        rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      } catch {
        rec = new MediaRecorder(stream);
      }
    }
    chunksRef.current = [];
    hasSpokenRef.current = false;
    recordStartedAtRef.current = Date.now();
    lastVoiceAtRef.current = Date.now();
    setElapsedSec(0);
    setStatusLabel('بيسمعك الآن... اتكلم بالعامية');
    setOrbOpen(true);
    setRecording(true);
    recordingRef.current = true;

    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
      }
    };

    rec.onstop = () => {
      const finalMime = rec.mimeType || mimeType || 'audio/webm';
      const blob = new Blob(chunksRef.current, { type: finalMime });
      chunksRef.current = [];
      void processRecordedAudio(blob, finalMime);
    };

    recorderRef.current = rec;
    rec.start(250);

    if (secIntervalRef.current) clearInterval(secIntervalRef.current);
    secIntervalRef.current = setInterval(() => {
      const sec = Math.floor((Date.now() - recordStartedAtRef.current) / 1000);
      setElapsedSec(sec);
      if (sec >= MAX_VOICE_SECONDS) {
        stopRecordingAndSend();
      }
    }, 250);
  };

  const startVadLoop = () => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const buffer = new Uint8Array(analyser.fftSize);

    const tick = () => {
      if (!armedRef.current) return;
      analyser.getByteTimeDomainData(buffer);
      let sum = 0;
      for (let i = 0; i < buffer.length; i++) {
        const v = (buffer[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / buffer.length);
      const normalized = Math.min(1, rms * 5.5);
      setVolume((prev) => prev * 0.6 + normalized * 0.4);

      const now = Date.now();
      if (recordingRef.current) {
        if (rms > SPEECH_RMS_THRESHOLD) {
          hasSpokenRef.current = true;
          lastVoiceAtRef.current = now;
        } else if (hasSpokenRef.current && now - lastVoiceAtRef.current >= SILENCE_FINISH_MS) {
          stopRecordingAndSend();
        } else if (!hasSpokenRef.current && now - recordStartedAtRef.current >= 6000) {
          // User opened orb but didn't speak for 6s -> close orb back to standby
          stopRecordingAndSend();
        }
      } else if (!processingRef.current && rms > SPEECH_RMS_THRESHOLD * 1.6) {
        // Wake-up from standby when user starts speaking ("يا جن ...")!
        startActiveRecording();
        hasSpokenRef.current = true;
        lastVoiceAtRef.current = now;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const armMicAndOpenOrb = async () => {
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

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

      startVadLoop();
      startActiveRecording();
    } catch {
      showToast('من فضلك اسمح باستخدام الميكروفون من المتصفح', 'error');
      disarmMic();
    }
  };

  const disarmMic = () => {
    armedRef.current = false;
    recordingRef.current = false;
    processingRef.current = false;
    setArmed(false);
    setRecording(false);
    setOrbOpen(false);
    setProcessing(false);
    setVolume(0);

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (secIntervalRef.current) clearInterval(secIntervalRef.current);
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    } catch {}
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    analyserRef.current = null;
  };

  const toggleGlobalMic = () => {
    if (armedRef.current) {
      disarmMic();
    } else {
      void armMicAndOpenOrb();
    }
  };

  return (
    <>
      {/* Full-screen 3D Animated Orb when actively listening/processing */}
      <VoiceOrbOverlay
        visible={orbOpen}
        listening={recording}
        processing={processing}
        volume={volume}
        elapsedSec={elapsedSec}
        maxSec={MAX_VOICE_SECONDS}
        statusLabel={statusLabel}
        onFinishNow={() => {
          hasSpokenRef.current = true;
          stopRecordingAndSend();
        }}
        onClose={disarmMic}
        onToggleHistory={() => {
          setShowHistory((v) => !v);
          setOrbOpen(false);
        }}
      />

      {/* Floating Bottom Corner Dock (Standby status, approval card, history & mic toggle) */}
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
            <button
              type="button"
              onClick={startActiveRecording}
              className="px-3 py-1.5 rounded-full bg-surface border border-border shadow-md text-[11px] font-semibold text-foreground flex items-center gap-1.5"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              <span>جن جاهز — اتكلم لفتحه</span>
            </button>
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
            title={armed ? 'إيقاف المايك' : 'تشغيل جن الصوتي'}
            className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-all ${
              armed
                ? 'bg-red-500 text-white animate-pulse'
                : 'bg-accent text-accent-foreground hover:scale-105'
            }`}
          >
            {armed ? <Square className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>
        </div>
      </div>
    </>
  );
}
