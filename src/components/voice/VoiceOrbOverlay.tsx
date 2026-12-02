'use client';

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageSquareText, Mic, Send, Sparkles, X } from 'lucide-react';

interface VoiceOrbOverlayProps {
  visible: boolean;
  listening: boolean;
  processing: boolean;
  volume: number; // 0..1 live voice level
  elapsedSec: number;
  maxSec: number;
  statusLabel: string;
  transcript?: string;
  onFinishNow: () => void;
  onClose: () => void;
  onToggleHistory: () => void;
}

const EQ_WEIGHTS = [
  0.22, 0.35, 0.55, 0.78, 0.92, 0.65, 1.0, 0.85, 0.6, 0.95, 0.72, 0.48,
  0.72, 0.95, 0.6, 0.85, 1.0, 0.65, 0.92, 0.78, 0.55, 0.35, 0.22,
];

const ORBIT_PARTICLES = [
  { angle: 0, dist: 128, size: 6, dur: 7.5 },
  { angle: 65, dist: 136, size: 4, dur: 9.2 },
  { angle: 140, dist: 124, size: 5, dur: 6.8 },
  { angle: 210, dist: 138, size: 4, dur: 8.4 },
  { angle: 285, dist: 130, size: 6, dur: 10.1 },
  { angle: 330, dist: 126, size: 3.5, dur: 7.1 },
];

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
  const activeScale = 1 + Math.min(0.18, volume * 0.28);
  const auraScale = 1 + Math.min(0.45, volume * 0.6);
  const remainingSec = Math.max(0, maxSec - elapsedSec);
  const progressPct = Math.min(100, Math.round((elapsedSec / maxSec) * 100));

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          key="voice-orb-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          dir="rtl"
          className="fixed inset-0 z-50 flex flex-col items-center justify-between px-6 py-8 sm:py-10 backdrop-blur-3xl bg-gradient-to-b from-[#EEF1F8]/95 via-[#E8ECF7]/95 to-[#DFE5F4]/95 dark:from-[#05060C]/95 dark:via-[#080B18]/95 dark:to-[#0C1024]/95"
        >
          {/* Top Status Pill Bar */}
          <div className="w-full max-w-md flex items-center justify-between">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/70 dark:bg-white/10 border border-black/5 dark:border-white/10 shadow-sm backdrop-blur-md text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <span
                className={`w-2 h-2 rounded-full ${
                  processing
                    ? 'bg-indigo-500 animate-ping'
                    : listening
                      ? 'bg-sky-500 animate-pulse'
                      : 'bg-zinc-400'
                }`}
              />
              <span>{processing ? 'جن يعالج الأمر...' : 'جن يستمع الآن'}</span>
            </div>

            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/70 dark:bg-white/10 border border-black/5 dark:border-white/10 shadow-sm backdrop-blur-md text-xs font-mono font-semibold text-zinc-700 dark:text-zinc-200">
              <span>{remainingSec}s</span>
              <span className="w-10 h-1.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                <span
                  className="block h-full bg-indigo-500 dark:bg-sky-400 transition-all duration-200"
                  style={{ width: `${100 - progressPct}%` }}
                />
              </span>
            </div>
          </div>

          {/* Center Crystal Plasma Orb + VFX */}
          <div className="relative flex flex-col items-center justify-center my-auto w-full max-w-md">
            <div className="relative flex items-center justify-center w-72 h-72 sm:w-80 sm:h-80">
              {/* Outer Ambient Aurora Bloom */}
              <motion.div
                animate={{
                  scale: processing ? [1, 1.18, 1] : auraScale,
                  opacity: processing ? [0.45, 0.75, 0.45] : 0.32 + volume * 0.45,
                }}
                transition={{
                  duration: processing ? 1.2 : 0.12,
                  repeat: processing ? Infinity : 0,
                }}
                className="absolute w-64 h-64 rounded-full blur-3xl bg-gradient-to-tr from-sky-400/50 via-indigo-400/45 to-violet-400/50 dark:from-sky-500/45 dark:via-blue-600/40 dark:to-violet-600/50 pointer-events-none"
              />

              {/* Concentric VFX Shockwave Rings */}
              <motion.div
                animate={{
                  scale: listening && volume > 0.12 ? [1, 1.42] : 1,
                  opacity: listening && volume > 0.12 ? [0.45, 0] : 0,
                }}
                transition={{ duration: 1.25, repeat: Infinity, ease: 'easeOut' }}
                className="absolute w-52 h-52 sm:w-60 sm:h-60 rounded-full border border-indigo-400/45 dark:border-sky-400/35 pointer-events-none"
              />
              <motion.div
                animate={{
                  scale: listening && volume > 0.2 ? [1, 1.58] : 1,
                  opacity: listening && volume > 0.2 ? [0.3, 0] : 0,
                }}
                transition={{ duration: 1.55, repeat: Infinity, ease: 'easeOut', delay: 0.35 }}
                className="absolute w-52 h-52 sm:w-60 sm:h-60 rounded-full border border-sky-400/40 dark:border-indigo-400/30 pointer-events-none"
              />

              {/* Orbital Luminous VFX Particles */}
              {ORBIT_PARTICLES.map((p, i) => (
                <motion.div
                  key={i}
                  animate={{ rotate: [p.angle, p.angle + 360] }}
                  transition={{
                    duration: processing ? p.dur * 0.45 : p.dur,
                    repeat: Infinity,
                    ease: 'linear',
                  }}
                  className="absolute inset-0 flex items-center justify-center pointer-events-none"
                >
                  <span
                    className="rounded-full bg-sky-400/80 dark:bg-sky-300/80 blur-[0.5px] shadow-[0_0_10px_rgba(96,165,250,0.9)]"
                    style={{
                      width: p.size,
                      height: p.size,
                      transform: `translateX(${p.dist + volume * 14}px)`,
                    }}
                  />
                </motion.div>
              ))}

              {/* Main Crystal Glass Plasma Sphere */}
              <motion.button
                type="button"
                onClick={onFinishNow}
                title="اضغط للتنفيذ الفوري"
                whileTap={{ scale: 0.96 }}
                animate={{
                  scale: processing ? [0.97, 1.04, 0.97] : activeScale,
                }}
                transition={{
                  scale: processing
                    ? { duration: 1.1, repeat: Infinity, ease: 'easeInOut' }
                    : { type: 'spring', stiffness: 280, damping: 18 },
                }}
                className="relative w-52 h-52 sm:w-60 sm:h-60 rounded-full cursor-pointer select-none overflow-hidden focus:outline-none ring-1 ring-white/90 dark:ring-white/25 shadow-[0_24px_70px_rgba(79,70,229,0.22),inset_0_2px_18px_rgba(255,255,255,0.95)] dark:shadow-[0_24px_80px_rgba(56,189,248,0.28),inset_0_2px_20px_rgba(255,255,255,0.25)] bg-gradient-to-br from-white/90 via-[#E8EEFF]/85 to-[#EBDFFF]/90 dark:from-[#0C1226]/95 dark:via-[#0B0F20]/95 dark:to-[#130E2A]/95"
              >
                {/* Internal Plasma Blob 1: Cobalt Blue */}
                <motion.div
                  animate={{
                    x: ['-12%', '16%', '-8%', '-12%'],
                    y: ['-10%', '8%', '14%', '-10%'],
                    scale: [1, 1.15 + volume * 0.2, 0.95, 1],
                    rotate: [0, 120, 240, 360],
                  }}
                  transition={{ duration: processing ? 4 : 8, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute -top-6 -start-6 w-44 h-44 rounded-full blur-2xl opacity-80 dark:opacity-90 pointer-events-none"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(79,112,255,0.92) 0%, rgba(99,102,241,0.55) 55%, transparent 80%)',
                  }}
                />

                {/* Internal Plasma Blob 2: Luminous Sky Cyan */}
                <motion.div
                  animate={{
                    x: ['18%', '-14%', '10%', '18%'],
                    y: ['-6%', '16%', '-12%', '-6%'],
                    scale: [1.05, 0.92, 1.18 + volume * 0.25, 1.05],
                    rotate: [360, 240, 120, 0],
                  }}
                  transition={{ duration: processing ? 3.5 : 7, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute top-2 -end-6 w-44 h-44 rounded-full blur-2xl opacity-85 dark:opacity-85 pointer-events-none"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(96,195,255,0.95) 0%, rgba(56,189,248,0.5) 55%, transparent 80%)',
                  }}
                />

                {/* Internal Plasma Blob 3: Soft Lavender / Violet */}
                <motion.div
                  animate={{
                    x: ['-8%', '14%', '-16%', '-8%'],
                    y: ['18%', '-8%', '10%', '18%'],
                    scale: [0.95, 1.15 + volume * 0.2, 1.0, 0.95],
                  }}
                  transition={{ duration: processing ? 4.2 : 9, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute -bottom-8 start-4 w-48 h-48 rounded-full blur-2xl opacity-75 dark:opacity-80 pointer-events-none"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(196,155,255,0.85) 0%, rgba(168,85,247,0.45) 55%, transparent 80%)',
                  }}
                />

                {/* Frosted Inner White Core Diffusion */}
                <div
                  className="absolute inset-0 pointer-events-none opacity-75 dark:opacity-20"
                  style={{
                    background:
                      'radial-gradient(circle at 48% 68%, rgba(255,255,255,0.96) 0%, rgba(255,255,255,0.45) 45%, transparent 72%)',
                  }}
                />

                {/* Top-Right Glass Specular Reflection */}
                <div
                  className="absolute top-3 end-7 w-14 h-7 rounded-full bg-white/85 dark:bg-white/35 blur-[3px] rotate-[28deg] pointer-events-none"
                />
                {/* Soft Rim Inner Glow */}
                <div
                  className="absolute inset-1 rounded-full border border-white/60 dark:border-sky-300/20 pointer-events-none"
                />
              </motion.button>
            </div>

            {/* Modern Glass Transcript & Status Card */}
            <motion.div
              layout
              className="mt-4 w-full px-5 py-4 rounded-2xl bg-white/65 dark:bg-white/[0.06] border border-white/80 dark:border-white/10 backdrop-blur-xl shadow-lg text-center space-y-1.5"
            >
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-600 dark:text-sky-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{processing ? 'جارٍ التحليل والتنفيذ' : 'اسمعك الآن'}</span>
              </div>
              <p className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white leading-snug">
                {transcript ? `“${transcript}”` : statusLabel}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                قل «نفذ» أو اضغط على الكرة للتنفيذ الفوري
              </p>
            </motion.div>

            {/* Mirrored 23-bar Reactive Equalizer */}
            <div className="mt-5 flex items-center justify-center gap-1 h-8">
              {EQ_WEIGHTS.map((weight, idx) => {
                const barH = processing
                  ? 8 + ((idx % 4) + 1) * 4
                  : Math.max(4, Math.round(5 + volume * 24 * weight));
                return (
                  <motion.span
                    key={idx}
                    animate={{ height: barH }}
                    transition={{ duration: 0.08 }}
                    className="w-1 rounded-full bg-gradient-to-t from-indigo-500 to-sky-400 dark:from-sky-400 dark:to-violet-400 opacity-85"
                  />
                );
              })}
            </div>
          </div>

          {/* Modern Floating 3-Button Bottom Dock */}
          <div className="px-5 py-2.5 rounded-full bg-white/75 dark:bg-white/[0.08] border border-white/90 dark:border-white/15 backdrop-blur-xl shadow-xl flex items-center gap-6">
            <button
              type="button"
              onClick={onToggleHistory}
              title="سجل الأوامر"
              className="w-11 h-11 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 flex items-center justify-center text-zinc-800 dark:text-white transition-colors"
            >
              <MessageSquareText className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onFinishNow}
              title="تنفيذ الأمر الآن"
              className="w-14 h-14 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 shadow-lg flex items-center justify-center hover:scale-105 active:scale-95 transition-transform ring-4 ring-indigo-500/20 dark:ring-sky-400/25"
            >
              {processing ? <Mic className="w-5 h-5 animate-pulse" /> : <Send className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              title="إغلاق الفويس"
              className="w-11 h-11 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 flex items-center justify-center text-zinc-800 dark:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
