'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Mic,
  RotateCcw,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, Card, Input, PageHeader, Select } from '@/components/ui/primitives';
import { repository } from '@/lib/data/repository';
import { Product } from '@/lib/data/types';
import { saveOfflineDraft } from '@/lib/data/offline-drafts';
import { ExpenseCategory, PaymentMethod, VoiceLocale } from '@/lib/i18n';
import { parseVoiceTranscript } from '@/lib/voice/parser';
import { ExtractedTransaction } from '@/lib/voice/types';

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export default function VoicePage() {
  const { t, voiceLocale, setVoiceLocale, isOnline, showToast, formatMoney } = useApp();
  const [speechSupported, setSpeechSupported] = useState(true);
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [extracted, setExtracted] = useState<ExtractedTransaction | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    repository.listProducts().then(setProducts).catch(() => undefined);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      recognitionRef.current?.abort();
    };
  }, []);

  const analyzeText = async (textToAnalyze: string) => {
    if (!textToAnalyze.trim()) return;
    setProcessing(true);
    setErrorMsg(null);
    setSavedSuccess(false);
    try {
      if (isOnline) {
        const res = await fetch('/api/voice/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ transcript: textToAnalyze }),
        });
        if (res.ok) {
          const data = (await res.json()) as ExtractedTransaction;
          setExtracted(data);
          return;
        }
      }
      setExtracted(parseVoiceTranscript(textToAnalyze));
    } catch {
      setExtracted(parseVoiceTranscript(textToAnalyze));
    } finally {
      setProcessing(false);
    }
  };

  const startRecording = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechSupported(false);
      return;
    }

    setErrorMsg(null);
    setSavedSuccess(false);
    setExtracted(null);
    setSeconds(0);

    const rec = new SpeechRec();
    rec.lang = voiceLocale;
    rec.continuous = true;
    rec.interimResults = true;

    let latestTranscript = transcript;
    rec.onresult = (event) => {
      let combined = '';
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0].transcript + ' ';
      }
      latestTranscript = combined.trim();
      setTranscript(latestTranscript);
    };

    rec.onerror = (event) => {
      if (event.error !== 'aborted') {
        setErrorMsg(event.error);
      }
      setRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
    };

    rec.onend = () => {
      setRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
      if (latestTranscript.trim()) {
        analyzeText(latestTranscript);
      }
    };

    recognitionRef.current = rec;
    rec.start();
    setRecording(true);
    timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
  };

  const stopRecording = () => {
    recognitionRef.current?.stop();
    setRecording(false);
    if (timerRef.current) clearInterval(timerRef.current);
  };

  const cancelRecording = () => {
    recognitionRef.current?.abort();
    setRecording(false);
    setSeconds(0);
    setTranscript('');
    setExtracted(null);
    if (timerRef.current) clearInterval(timerRef.current);
  };

  const handleConfirmSave = async () => {
    if (!extracted) return;
    setSaving(true);
    setErrorMsg(null);

    try {
      const idempotencyKey = `voice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      if (!isOnline) {
        await saveOfflineDraft({
          id: idempotencyKey,
          kind: extracted.intent === 'expense' ? 'expense' : 'sale',
          payload: extracted as unknown as Record<string, unknown>,
          createdAt: new Date().toISOString(),
        });
        showToast(t.common.offlineBanner, 'info');
        setSavedSuccess(true);
        return;
      }

      if (extracted.intent === 'expense') {
        const amount = extracted.totalAmount ?? 0;
        if (amount <= 0) throw new Error('Expense amount must be positive');
        await repository.createExpense({
          amount,
          category: extracted.expenseCategory ?? 'other',
          description: extracted.description || extracted.rawTranscript,
          paymentMethod: extracted.paymentMethod,
          account: extracted.paymentMethod === 'cash' ? 'cash_drawer' : 'bank',
          source: 'voice',
          idempotencyKey,
        });
      } else if (extracted.intent === 'stock_addition' && selectedProductId) {
        const qty = extracted.quantity ?? 1;
        await repository.adjustStock(
          selectedProductId,
          'addition',
          qty,
          extracted.description || extracted.rawTranscript
        );
      } else {
        const qty = extracted.quantity ?? 1;
        const unitPrice =
          extracted.unitPrice ??
          (extracted.totalAmount ? Math.round((extracted.totalAmount / qty) * 100) / 100 : 0);
        const total = Math.round(qty * unitPrice * 100) / 100;
        const paid = Math.min(extracted.paidAmount ?? total, total);

        const matchedProd = products.find((p) => p.id === selectedProductId);
        await repository.createSale({
          items: [
            {
              productId: matchedProd?.id ?? null,
              productName: matchedProd?.name ?? extracted.productName ?? extracted.description.slice(0, 40),
              quantity: qty,
              unitPrice,
            },
          ],
          discount: 0,
          amountPaid: paid,
          paymentMethod: extracted.paymentMethod,
          customerName: extracted.customerName ?? undefined,
          notes: extracted.rawTranscript,
          source: 'voice',
          idempotencyKey,
        });
      }

      setSavedSuccess(true);
      showToast(t.voice.savedSuccess, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const formattedTime = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(
    seconds % 60
  ).padStart(2, '0')}`;

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <PageHeader
        title={t.voice.title}
        subtitle={t.voice.subtitle}
        actions={
          <div className="w-44">
            <Select
              value={voiceLocale}
              onChange={(e) => setVoiceLocale(e.target.value as VoiceLocale)}
              aria-label={t.voice.localeLabel}
            >
              <option value="ar-EG">🇪🇬 مصري (ar-EG)</option>
              <option value="ar-SA">🇸🇦 خليجي (ar-SA)</option>
              <option value="en-US">🇺🇸 English (en-US)</option>
            </Select>
          </div>
        }
      />

      {!speechSupported && (
        <Card className="p-4 border-amber-500/30 bg-amber-500/10 text-amber-300 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{t.voice.unsupportedBrowser}</span>
        </Card>
      )}

      {/* Microphone Hero */}
      <Card glass className="p-6 md:p-8 flex flex-col items-center text-center gap-5">
        <button
          type="button"
          onClick={recording ? stopRecording : startRecording}
          disabled={!speechSupported && !recording}
          className={`w-24 h-24 rounded-full flex items-center justify-center transition-all ${
            recording
              ? 'bg-red-500 text-white voice-pulse'
              : 'bg-accent text-accent-foreground shadow-glow-accent hover:scale-105'
          } disabled:opacity-40`}
        >
          {recording ? <Square className="w-8 h-8" /> : <Mic className="w-9 h-9" />}
        </button>

        {/* Waveform bars */}
        <div className="h-8 flex items-center justify-center gap-1.5">
          {[14, 24, 18, 30, 22, 28, 16, 26, 14].map((h, idx) => (
            <span
              key={idx}
              className={`w-1.5 rounded-full transition-all duration-300 ${
                recording ? 'bg-accent animate-pulse' : 'bg-surface-higher'
              }`}
              style={{
                height: recording ? `${h}px` : '8px',
                animationDelay: `${idx * 90}ms`,
              }}
            />
          ))}
        </div>

        <div className="space-y-1">
          <p className="text-sm font-semibold">
            {recording
              ? `${t.voice.listening} (${formattedTime})`
              : processing
              ? t.voice.processing
              : t.voice.tapToSpeak}
          </p>
        </div>

        {recording && (
          <div className="flex items-center gap-2">
            <Button variant="danger" size="sm" onClick={stopRecording}>
              <Square className="w-3.5 h-3.5" />
              {t.voice.stop}
            </Button>
            <Button variant="ghost" size="sm" onClick={cancelRecording}>
              <X className="w-3.5 h-3.5" />
              {t.voice.cancel}
            </Button>
          </div>
        )}
      </Card>

      {/* Editable Transcript */}
      <Card className="p-5 space-y-3">
        <label className="block text-xs font-medium text-muted-foreground">
          {t.voice.transcriptLabel}
        </label>
        <textarea
          rows={3}
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder={t.voice.transcriptPlaceholder}
          className="w-full rounded-xl bg-surface-elevated border border-border p-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            onClick={() => analyzeText(transcript)}
            disabled={!transcript.trim() || processing}
          >
            <Sparkles className="w-4 h-4" />
            {processing ? t.voice.processing : t.voice.analyzeTranscript}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={cancelRecording}>
            <RotateCcw className="w-3.5 h-3.5" />
            {t.voice.retry}
          </Button>
        </div>

        <div className="pt-2 border-t border-border">
          <p className="text-[11px] text-muted-foreground mb-2">{t.voice.examplesTitle}</p>
          <div className="flex flex-wrap gap-1.5">
            {t.voice.examples.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => {
                  setTranscript(ex);
                  analyzeText(ex);
                }}
                className="text-xs px-3 py-1.5 rounded-lg bg-surface-elevated hover:bg-surface-higher text-muted-foreground hover:text-foreground transition-colors text-start"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {errorMsg && (
        <Card className="p-4 border-red-500/30 bg-red-500/10 text-red-400 text-sm">
          {errorMsg}
        </Card>
      )}

      {savedSuccess && (
        <Card className="p-4 border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{t.voice.savedSuccess}</span>
        </Card>
      )}

      {/* Extracted Preview */}
      {extracted && (
        <Card glass className="p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-semibold text-base">{t.voice.previewTitle}</h2>
            <div className="flex items-center gap-2">
              <Badge tone="accent">
                {extracted.intent === 'sale'
                  ? t.voice.intentSale
                  : extracted.intent === 'expense'
                  ? t.voice.intentExpense
                  : extracted.intent === 'stock_addition'
                  ? t.voice.intentStock
                  : t.voice.intentUnknown}
              </Badge>
              <Badge tone="neutral">
                {t.voice.confidence}: {Math.round(extracted.confidence * 100)}%
              </Badge>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">{t.common.status}</label>
              <Select
                value={extracted.intent}
                onChange={(e) =>
                  setExtracted({
                    ...extracted,
                    intent: e.target.value as ExtractedTransaction['intent'],
                  })
                }
              >
                <option value="sale">{t.voice.intentSale}</option>
                <option value="expense">{t.voice.intentExpense}</option>
                <option value="stock_addition">{t.voice.intentStock}</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                {t.sales.paymentMethod}
              </label>
              <Select
                value={extracted.paymentMethod}
                onChange={(e) =>
                  setExtracted({
                    ...extracted,
                    paymentMethod: e.target.value as PaymentMethod,
                  })
                }
              >
                {Object.entries(t.paymentMethods).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>

            {extracted.intent !== 'expense' && (
              <div>
                <label className="block text-xs text-muted-foreground mb-1">
                  {t.voice.productLabel}
                </label>
                <Select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                >
                  <option value="">{t.sales.customItem}</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.currentStock})
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {extracted.intent === 'expense' && (
              <div>
                <label className="block text-xs text-muted-foreground mb-1">
                  {t.voice.categoryLabel}
                </label>
                <Select
                  value={extracted.expenseCategory ?? 'other'}
                  onChange={(e) =>
                    setExtracted({
                      ...extracted,
                      expenseCategory: e.target.value as ExpenseCategory,
                    })
                  }
                >
                  {Object.entries(t.expenses.categories).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {extracted.intent !== 'expense' && (
              <div>
                <label className="block text-xs text-muted-foreground mb-1">
                  {t.voice.quantityLabel}
                </label>
                <Input
                  type="number"
                  step="any"
                  value={extracted.quantity ?? 1}
                  onChange={(e) => {
                    const qty = Number(e.target.value) || 0;
                    const price = extracted.unitPrice ?? 0;
                    const total = Math.round(qty * price * 100) / 100;
                    setExtracted({
                      ...extracted,
                      quantity: qty,
                      totalAmount: total,
                      paidAmount: Math.min(extracted.paidAmount ?? total, total),
                    });
                  }}
                />
              </div>
            )}

            {extracted.intent !== 'expense' && (
              <div>
                <label className="block text-xs text-muted-foreground mb-1">
                  {t.voice.unitPriceLabel}
                </label>
                <Input
                  type="number"
                  step="any"
                  value={extracted.unitPrice ?? 0}
                  onChange={(e) => {
                    const price = Number(e.target.value) || 0;
                    const qty = extracted.quantity ?? 1;
                    const total = Math.round(qty * price * 100) / 100;
                    setExtracted({
                      ...extracted,
                      unitPrice: price,
                      totalAmount: total,
                      paidAmount: total,
                      remainingAmount: 0,
                    });
                  }}
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                {t.voice.totalLabel}
              </label>
              <Input
                type="number"
                step="any"
                value={extracted.totalAmount ?? 0}
                onChange={(e) =>
                  setExtracted({ ...extracted, totalAmount: Number(e.target.value) || 0 })
                }
              />
            </div>

            {extracted.intent === 'sale' && (
              <>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">
                    {t.voice.paidLabel}
                  </label>
                  <Input
                    type="number"
                    step="any"
                    value={extracted.paidAmount ?? 0}
                    onChange={(e) => {
                      const paid = Number(e.target.value) || 0;
                      const total = extracted.totalAmount ?? 0;
                      setExtracted({
                        ...extracted,
                        paidAmount: paid,
                        remainingAmount: Math.max(0, total - paid),
                      });
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">
                    {t.voice.customerLabel}
                  </label>
                  <Input
                    value={extracted.customerName ?? ''}
                    onChange={(e) => setExtracted({ ...extracted, customerName: e.target.value })}
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs text-muted-foreground mb-1">
                {t.voice.descriptionLabel}
              </label>
              <Input
                value={extracted.description}
                onChange={(e) => setExtracted({ ...extracted, description: e.target.value })}
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-border">
            <div className="text-sm">
              <span className="text-muted-foreground">{t.common.total}: </span>
              <span className="font-bold">{formatMoney(extracted.totalAmount ?? 0)}</span>
            </div>
            <Button onClick={handleConfirmSave} disabled={saving}>
              <CheckCircle2 className="w-4 h-4" />
              {saving ? t.common.saving : t.voice.confirmAndSave}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
