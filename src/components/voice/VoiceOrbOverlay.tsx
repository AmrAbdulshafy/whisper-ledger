'use client';

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageSquareText, Mic, Send, X } from 'lucide-react';

interface VoiceOrbOverlayProps {
  visible: boolean;
  listening: boolean;
  processing: boolean;
  volume: number; // 0..1 live mic RMS level
  elapsedSec: number;
  maxSec: number;
  statusLabel: string;
  transcript?: string;
  onFinishNow: () => void;
  onClose: () => void;
  onToggleHistory: () => void;
}

const WAVE_BARS = [0.35, 0.65, 0.95, 0.75, 1.0, 0.7, 0.9, 0.55, 0.35];

export function VoiceOrbOverlay({
  visible,
  listening,
  processing,
  volume,
  elapsedSec,
  maxSec,
  statusLabel,
  transcript,
  onFinishNow,
  onClose,
  onToggleHistory,
}: VoiceOrbOverlayProps) {
  const activeScale = 1 + Math.min(0.28, volume * 0.42);
  const glowScale = 1 + Math.min(0.48, volume * 0.65);
  const remainingSec = Math.max(0, maxSec - elapsedSec);

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          key="voice-orb-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-between px-6 py-10 backdrop-blur-2xl bg-gradient-to-b from-white/95 via-slate-50/95 to-indigo-100/90 dark:from-[#060609]/95 dark:via-[#0d0a1c]/95 dark:to-[#180f36]/95"
        >
          {/* Top Bar */}
          <div className="w-full max-w-md flex items-center justify-between">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/5 dark:bg-white/10 text-xs font-semibold text-zinc-900 dark:text-white">
              <span
                className={`w-2 h-2 rounded-full ${
                  processing ? 'bg-violet-500 animate-ping' : listening ? 'bg-red-500 animate-pulse' : 'bg-zinc-400'
                }`}
              />
              <span>{processing ? 'جارٍ الفهم والتنفيذ...' : 'الاستماع نشط...'}</span>
            </div>

            <div className="px-3 py-1 rounded-full bg-black/5 dark:bg-white/10 text-xs font-mono font-semibold text-zinc-700 dark:text-zinc-200">
              {remainingSec}s / {maxSec}s
            </div>
          </div>

          {/* Center 3D Animated Orb */}
          <div className="relative flex flex-col items-center justify-center my-auto">
            {/* Ambient voice-reactive halo */}
            <motion.div
              animate={{
                scale: processing ? [1, 1.15, 1] : glowScale,
                opacity: processing ? [0.45, 0.75, 0.45] : 0.28 + volume * 0.5,
              }}
              transition={{ duration: processing ? 1.1 : 0.08, repeat: processing ? Infinity : 0 }}
              className="absolute w-72 h-72 rounded-full blur-3xl bg-gradient-to-tr from-cyan-300/60 via-violet-400/50 to-fuchsia-400/60 dark:from-violet-600/55 dark:via-indigo-500/45 dark:to-cyan-400/40 pointer-events-none"
            />

            {/* Main 3D Glass / Iridescent Orb */}
            <motion.button
              type="button"
              onClick={onFinishNow}
              title="اضغط للتنفيذ الفوري"
              animate={{
                scale: processing ? [0.96, 1.05, 0.96] : activeScale,
                rotate: processing ? 360 : volume * 18,
                borderRadius: [
                  '46% 54% 51% 49% / 48% 45% 55% 52%',
                  '54% 46% 45% 55% / 52% 56% 44% 48%',
                  '48% 52% 56% 44% / 45% 49% 51% 55%',
                  '46% 54% 51% 49% / 48% 45% 55% 52%',
                ],
              }}
              transition={{
                scale: { type: 'spring', stiffness: 260, damping: 18 },
                rotate: processing
                  ? { duration: 2.2, repeat: Infinity, ease: 'linear' }
                  : { type: 'spring', stiffness: 180, damping: 20 },
                borderRadius: { duration: 4.5, repeat: Infinity, ease: 'easeInOut' },
              }}
              className="relative w-52 h-52 sm:w-60 sm:h-60 cursor-pointer select-none shadow-[0_24px_70px_rgba(124,58,237,0.35)] dark:shadow-[0_24px_80px_rgba(139,92,246,0.45)] overflow-hidden focus:outline-none"
              style={{
                background:
                  'radial-gradient(circle at 30% 28%, rgba(255,255,255,0.92) 0%, rgba(186,230,253,0.85) 24%, rgba(196,181,253,0.9) 54%, rgba(240,171,252,0.88) 82%, rgba(99,102,241,0.9) 100%)',
              }}
            >
              {/* Dark-mode obsidian glass overlay inside the orb */}
              <div
                className="hidden dark:block absolute inset-0"
                style={{
                  background:
                    'radial-gradient(circle at 32% 28%, rgba(192,132,252,0.55) 0%, rgba(49,16,99,0.92) 38%, rgba(9,9,14,0.97) 72%, rgba(56,189,248,0.45) 100%)',
                }}
              />

              {/* Swirling inner 3D ribbons */}
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 9, repeat: Infinity, ease: 'linear' }}
                className="absolute inset-3 rounded-full border-2 border-white/50 dark:border-violet-300/30"
                style={{
                  boxShadow: 'inset 0 8px 28px rgba(255,255,255,0.55), inset 0 -10px 28px rgba(109,40,217,0.35)',
                }}
              />
              <motion.div
                animate={{ rotate: -360 }}
                transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
                className="absolute inset-7 rounded-full border border-white/60 dark:border-cyan-300/35"
              />
              {/* Specular glass highlight */}
              <div className="absolute top-4 start-7 w-20 h-10 rounded-full bg-white/55 dark:bg-white/20 blur-md -rotate-25 pointer-events-none" />
            </motion.button>

            {/* Caption & Live Transcript */}
            <div className="mt-8 text-center space-y-2 max-w-sm">
              <p className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white">
                {transcript ? `“${transcript}”` : statusLabel}
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                اتكلم بالعامية براحتك — قل «نفذ» أو اسكت لحظة وهيتم التنفيذ فورًا
              </p>
            </div>

            {/* Live Reactive Waveform Bars */}
            <div className="mt-6 flex items-center justify-center gap-1.5 h-8">
              {WAVE_BARS.map((weight, idx) => {
                const barH = processing
                  ? 10 + ((idx % 3) + 1) * 6
                  : Math.max(6, Math.round(8 + volume * 26 * weight));
                return (
                  <motion.span
                    key={idx}
                    animate={{ height: barH }}
                    transition={{ duration: 0.08 }}
                    className="w-1.5 rounded-full bg-zinc-900/80 dark:bg-white/90"
                  />
                );
              })}
            </div>
          </div>

          {/* Bottom 3-button dock matching reference layout */}
          <div className="w-full max-w-xs flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={onToggleHistory}
              title="سجل الأوامر"
              className="w-12 h-12 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 flex items-center justify-center text-zinc-800 dark:text-white transition-colors"
            >
              <MessageSquareText className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onFinishNow}
              title="تنفيذ الأمر الآن"
              className="w-16 h-16 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition-transform ring-4 ring-violet-500/25"
            >
              {processing ? <Mic className="w-6 h-6 animate-pulse" /> : <Send className="w-6 h-6" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              title="إغلاق الفويس"
              className="w-12 h-12 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 flex items-center justify-center text-zinc-800 dark:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
