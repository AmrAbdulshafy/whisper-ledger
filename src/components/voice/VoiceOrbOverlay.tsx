'use client';

import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageSquareText, Mic, Send, X } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';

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

/**
 * ChatGPT-inspired Monochrome 3D Orb with organic fluid mesh & breathing motion
 * Adapts cleanly to Light Mode (obsidian/slate/silver) and Dark Mode (pure white/smoke/charcoal).
 */
function MonochromeOrbCanvas({
  volume,
  processing,
  listening,
  isDark,
}: {
  volume: number;
  processing: boolean;
  listening: boolean;
  isDark: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const volumeRef = useRef(volume);
  const processingRef = useRef(processing);
  const listeningRef = useRef(listening);
  const isDarkRef = useRef(isDark);

  volumeRef.current = volume;
  processingRef.current = processing;
  listeningRef.current = listening;
  isDarkRef.current = isDark;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 250;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    let rafId = 0;
    let t = 0;

    const render = () => {
      const v = volumeRef.current;
      const isProc = processingRef.current;
      const isListen = listeningRef.current;
      const dark = isDarkRef.current;

      t += isProc ? 0.052 : 0.02 + v * 0.036;
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const baseR = 88 + (isProc ? Math.sin(t * 2.5) * 4 : v * 10);

      // Build organic morphing sphere path
      ctx.save();
      ctx.beginPath();
      const wobble = isProc ? 5.5 : isListen ? 2.2 + v * 9.5 : 2.0;
      const steps = 96;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const n1 = Math.sin(a * 3 + t * 1.5) * wobble;
        const n2 = Math.cos(a * 2 - t * 1.1) * (wobble * 0.65);
        const n3 = Math.sin(a * 5 + t * 0.8) * (wobble * 0.3);
        const r = baseR + n1 + n2 + n3;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      // 3D Monochrome Sphere Shading
      const lx = cx - baseR * 0.32 + Math.sin(t * 0.8) * 6;
      const ly = cy - baseR * 0.32 + Math.cos(t * 0.7) * 6;
      const sphereGrad = ctx.createRadialGradient(lx, ly, baseR * 0.08, cx, cy, baseR * 1.18);

      if (dark) {
        sphereGrad.addColorStop(0, '#FFFFFF');
        sphereGrad.addColorStop(0.28, '#E4E4E7');
        sphereGrad.addColorStop(0.62, '#52525B');
        sphereGrad.addColorStop(0.88, '#18181B');
        sphereGrad.addColorStop(1, '#09090B');
      } else {
        sphereGrad.addColorStop(0, '#71717A');
        sphereGrad.addColorStop(0.28, '#27272A');
        sphereGrad.addColorStop(0.68, '#09090B');
        sphereGrad.addColorStop(1, '#000000');
      }

      ctx.fillStyle = sphereGrad;
      ctx.fill();
      ctx.clip();

      // Internal Monochrome Fluid Smoke / Mist Ribbons
      for (let layer = 0; layer < 3; layer++) {
        ctx.beginPath();
        const yOff = (layer - 1) * 26;
        for (let x = cx - baseR - 14; x <= cx + baseR + 14; x += 6) {
          const nx = (x - cx) / baseR;
          const y =
            cy +
            yOff +
            Math.sin(nx * 2.6 + t * (1.2 + layer * 0.35) + layer) * (10 + v * 14) +
            Math.cos(nx * 1.5 - t) * 6;
          if (x === cx - baseR - 14) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = dark
          ? `rgba(255, 255, 255, ${0.14 + layer * 0.06})`
          : `rgba(255, 255, 255, ${0.1 + layer * 0.05})`;
        ctx.lineWidth = 14 - layer * 2;
        ctx.filter = 'blur(6px)';
        ctx.stroke();
      }
      ctx.filter = 'none';

      // Subtle Monochrome Rim Specular
      ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.45)' : 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return <canvas ref={canvasRef} className="w-[250px] h-[250px] pointer-events-none" />;
}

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
  const { resolvedTheme } = useApp();
  const isDark = resolvedTheme === 'dark';

  const activeScale = 1 + Math.min(0.12, volume * 0.2);
  const auraScale = 1 + Math.min(0.35, volume * 0.5);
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
          transition={{ duration: 0.22 }}
          dir="rtl"
          className="fixed inset-0 z-50 flex flex-col items-center justify-between px-6 py-8 sm:py-10 backdrop-blur-3xl bg-[#F7F7F8]/95 dark:bg-[#09090B]/95"
        >
          {/* Minimalist Monochrome Top Bar */}
          <div className="w-full max-w-md flex items-center justify-between">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/5 dark:bg-white/10 border border-black/10 dark:border-white/10 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <span
                className={`w-2 h-2 rounded-full ${
                  processing
                    ? 'bg-zinc-900 dark:bg-white animate-ping'
                    : listening
                      ? 'bg-zinc-900 dark:bg-white animate-pulse'
                      : 'bg-zinc-400'
                }`}
              />
              <span>{processing ? 'جن يعالج الأمر...' : 'جن يستمع الآن'}</span>
            </div>

            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/5 dark:bg-white/10 border border-black/10 dark:border-white/10 text-xs font-mono font-semibold text-zinc-700 dark:text-zinc-200">
              <span>{remainingSec}s</span>
              <span className="w-10 h-1.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                <span
                  className="block h-full bg-zinc-900 dark:bg-white transition-all duration-200"
                  style={{ width: `${100 - progressPct}%` }}
                />
              </span>
            </div>
          </div>

          {/* Center ChatGPT-Style Monochrome 3D Orb */}
          <div className="relative flex flex-col items-center justify-center my-auto w-full max-w-md">
            <div className="relative flex items-center justify-center w-72 h-72 sm:w-80 sm:h-80">
              {/* Monochrome Soft Ambient Halo */}
              <motion.div
                animate={{
                  scale: processing ? [1, 1.15, 1] : auraScale,
                  opacity: processing ? [0.22, 0.42, 0.22] : 0.14 + volume * 0.24,
                }}
                transition={{
                  duration: processing ? 1.1 : 0.12,
                  repeat: processing ? Infinity : 0,
                }}
                className="absolute w-64 h-64 rounded-full blur-3xl bg-zinc-900/25 dark:bg-white/25 pointer-events-none"
              />

              {/* Monochrome Concentric Ripple Rings */}
              <motion.div
                animate={{
                  scale: listening && volume > 0.1 ? [1, 1.38] : 1,
                  opacity: listening && volume > 0.1 ? [0.35, 0] : 0,
                }}
                transition={{ duration: 1.15, repeat: Infinity, ease: 'easeOut' }}
                className="absolute w-56 h-56 rounded-full border border-zinc-900/25 dark:border-white/25 pointer-events-none"
              />
              <motion.div
                animate={{
                  scale: listening && volume > 0.18 ? [1, 1.54] : 1,
                  opacity: listening && volume > 0.18 ? [0.22, 0] : 0,
                }}
                transition={{ duration: 1.45, repeat: Infinity, ease: 'easeOut', delay: 0.3 }}
                className="absolute w-56 h-56 rounded-full border border-zinc-900/15 dark:border-white/15 pointer-events-none"
              />

              {/* Interactive Orb Button */}
              <motion.button
                type="button"
                onClick={onFinishNow}
                title="اضغط للتنفيذ الفوري"
                whileTap={{ scale: 0.95 }}
                animate={{
                  scale: processing ? [0.97, 1.04, 0.97] : activeScale,
                }}
                transition={{
                  scale: processing
                    ? { duration: 1.0, repeat: Infinity, ease: 'easeInOut' }
                    : { type: 'spring', stiffness: 280, damping: 18 },
                }}
                className="relative w-[250px] h-[250px] rounded-full cursor-pointer select-none focus:outline-none flex items-center justify-center"
              >
                <MonochromeOrbCanvas
                  volume={volume}
                  processing={processing}
                  listening={listening}
                  isDark={isDark}
                />
              </motion.button>
            </div>

            {/* Clean Monochrome Transcript Display */}
            <motion.div
              layout
              className="mt-3 w-full px-5 py-4 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 backdrop-blur-xl text-center space-y-1.5"
            >
              <p className="text-base sm:text-lg font-bold text-zinc-950 dark:text-white leading-snug">
                {transcript ? `“${transcript}”` : statusLabel}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                قل «نفذ» أو اضغط على الكرة للتنفيذ الفوري
              </p>
            </motion.div>

            {/* Monochrome 23-bar Equalizer */}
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
                    className="w-1 rounded-full bg-zinc-900 dark:bg-white opacity-80"
                  />
                );
              })}
            </div>
          </div>

          {/* ChatGPT-Style Monochrome Bottom Control Dock */}
          <div className="px-5 py-2.5 rounded-full bg-white/80 dark:bg-zinc-900/90 border border-black/10 dark:border-white/15 backdrop-blur-xl shadow-xl flex items-center gap-6">
            <button
              type="button"
              onClick={onToggleHistory}
              title="سجل الأوامر"
              className="w-11 h-11 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 flex items-center justify-center text-zinc-900 dark:text-white transition-colors"
            >
              <MessageSquareText className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onFinishNow}
              title="تنفيذ الأمر الآن"
              className="w-14 h-14 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 shadow-lg flex items-center justify-center hover:scale-105 active:scale-95 transition-transform ring-4 ring-black/10 dark:ring-white/15"
            >
              {processing ? <Mic className="w-5 h-5 animate-pulse" /> : <Send className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              title="إغلاق الفويس"
              className="w-11 h-11 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 flex items-center justify-center text-zinc-900 dark:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
