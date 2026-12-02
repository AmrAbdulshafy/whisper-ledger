'use client';

import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageSquareText, Send, X } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';

interface VoiceOrbOverlayProps {
  armed: boolean;
  active: boolean; // listening || processing
  listening: boolean;
  processing: boolean;
  volume: number; // 0..1 live voice level
  elapsedSec: number;
  maxSec: number;
  statusLabel: string;
  transcript?: string;
  onOrbTap: () => void;
  onFinishNow: () => void;
  onSleep: () => void;
  onToggleHistory: () => void;
}

const EQ_WEIGHTS = [0.25, 0.55, 0.85, 1.0, 0.72, 0.95, 0.6, 0.85, 0.45, 0.25];

/**
 * ChatGPT-inspired Monochrome 3D Orb rendered at the bottom-center of the viewport.
 */
function MonochromeOrbCanvas({
  volume,
  processing,
  listening,
  isDark,
  sizePx,
}: {
  volume: number;
  processing: boolean;
  listening: boolean;
  isDark: boolean;
  sizePx: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const volumeRef = useRef(volume);
  const processingRef = useRef(processing);
  const listeningRef = useRef(listening);
  const isDarkRef = useRef(isDark);
  const sizeRef = useRef(sizePx);

  volumeRef.current = volume;
  processingRef.current = processing;
  listeningRef.current = listening;
  isDarkRef.current = isDark;
  sizeRef.current = sizePx;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const dim = 96;
    canvas.width = dim * dpr;
    canvas.height = dim * dpr;
    ctx.scale(dpr, dpr);

    let rafId = 0;
    let t = 0;

    const render = () => {
      const v = volumeRef.current;
      const isProc = processingRef.current;
      const isListen = listeningRef.current;
      const dark = isDarkRef.current;

      t += isProc ? 0.055 : isListen ? 0.025 + v * 0.036 : 0.012;
      ctx.clearRect(0, 0, dim, dim);

      const cx = dim / 2;
      const cy = dim / 2;
      const baseR = (isListen || isProc ? 36 : 31) + (isProc ? Math.sin(t * 2.5) * 2 : v * 4.5);

      ctx.save();
      ctx.beginPath();
      const wobble = isProc ? 2.8 : isListen ? 1.4 + v * 4.5 : 0.9;
      const steps = 72;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const n1 = Math.sin(a * 3 + t * 1.5) * wobble;
        const n2 = Math.cos(a * 2 - t * 1.1) * (wobble * 0.65);
        const r = baseR + n1 + n2;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      const lx = cx - baseR * 0.32 + Math.sin(t * 0.8) * 3;
      const ly = cy - baseR * 0.32 + Math.cos(t * 0.7) * 3;
      const sphereGrad = ctx.createRadialGradient(lx, ly, baseR * 0.08, cx, cy, baseR * 1.18);

      if (dark) {
        sphereGrad.addColorStop(0, '#FFFFFF');
        sphereGrad.addColorStop(0.3, '#E4E4E7');
        sphereGrad.addColorStop(0.65, '#52525B');
        sphereGrad.addColorStop(0.9, '#18181B');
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

      // Internal monochrome smoke ribbons
      for (let layer = 0; layer < 2; layer++) {
        ctx.beginPath();
        const yOff = (layer - 0.5) * 14;
        for (let x = cx - baseR - 6; x <= cx + baseR + 6; x += 4) {
          const nx = (x - cx) / baseR;
          const y =
            cy +
            yOff +
            Math.sin(nx * 2.5 + t * (1.2 + layer * 0.35) + layer) * (5 + v * 7);
          if (x === cx - baseR - 6) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = dark
          ? `rgba(255, 255, 255, ${0.18 + layer * 0.08})`
          : `rgba(255, 255, 255, ${0.14 + layer * 0.06})`;
        ctx.lineWidth = 7 - layer * 2;
        ctx.filter = 'blur(3px)';
        ctx.stroke();
      }
      ctx.filter = 'none';

      ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.45)' : 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: sizePx, height: sizePx }}
      className="pointer-events-none block"
    />
  );
}

export function VoiceOrbOverlay({
  armed,
  active,
  listening,
  processing,
  volume,
  elapsedSec,
  maxSec,
  statusLabel,
  transcript,
  onOrbTap,
  onFinishNow,
  onSleep,
  onToggleHistory,
}: VoiceOrbOverlayProps) {
  const { resolvedTheme } = useApp();
  const isDark = resolvedTheme === 'dark';

  const remainingSec = Math.max(0, maxSec - elapsedSec);
  const orbSize = active ? 84 : 62;
  const activeScale = active ? 1 + Math.min(0.14, volume * 0.22) : 1;

  return (
    <div
      dir="rtl"
      className="fixed bottom-3.5 md:bottom-5 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2.5 pointer-events-none"
    >
      {/* Compact Floating Transcript Pill directly above the Bottom-Middle Orb (never opens a new page) */}
      <AnimatePresence>
        {active ? (
          <motion.div
            key="voice-live-bubble"
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.94 }}
            transition={{ duration: 0.18 }}
            className="pointer-events-auto w-[88vw] max-w-sm px-4 py-3 rounded-2xl bg-white/95 dark:bg-zinc-900/95 border border-zinc-200 dark:border-white/15 backdrop-blur-2xl shadow-[0_18px_48px_rgba(9,9,11,0.14)] dark:shadow-2xl space-y-2"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    processing
                      ? 'bg-zinc-900 dark:bg-white animate-ping'
                      : 'bg-zinc-900 dark:bg-white animate-pulse'
                  }`}
                />
                <span>{processing ? 'جن يعالج الأمر...' : 'جن يستمع الآن'}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono">{remainingSec}s</span>
                <button
                  type="button"
                  onClick={onFinishNow}
                  title="تنفيذ فوري"
                  className="p-1 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:scale-105 transition-transform"
                >
                  <Send className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={onSleep}
                  title="وضع السكون"
                  className="p-1 rounded-full bg-black/5 dark:bg-white/10 text-zinc-700 dark:text-zinc-200 hover:bg-black/10"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>

            <p className="text-xs sm:text-sm font-bold text-zinc-950 dark:text-white leading-snug text-center">
              {transcript ? `“${transcript}”` : statusLabel}
            </p>

            {/* Compact Monochrome Equalizer */}
            <div className="flex items-center justify-center gap-1 h-4">
              {EQ_WEIGHTS.map((weight, idx) => {
                const barH = processing
                  ? 5 + ((idx % 3) + 1) * 3
                  : Math.max(3, Math.round(3 + volume * 13 * weight));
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
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Global Bottom-Middle 3D Monochrome Orb (No Mic Icon) */}
      <div className="relative flex items-center justify-center pointer-events-auto">
        {/* Monochrome Ripple Ring when listening */}
        {active ? (
          <motion.div
            animate={{
              scale: listening && volume > 0.08 ? [1, 1.48] : [1, 1.25],
              opacity: [0.35, 0],
            }}
            transition={{ duration: 1.15, repeat: Infinity, ease: 'easeOut' }}
            className="absolute w-20 h-20 rounded-full border border-zinc-900/35 dark:border-white/35 pointer-events-none"
          />
        ) : null}

        {/* Subtle History Toggle Pill on the side when active or armed */}
        <button
          type="button"
          onClick={onToggleHistory}
          title="سجل الأوامر"
          className="absolute -start-10 w-7 h-7 rounded-full bg-surface/90 border border-border text-foreground shadow flex items-center justify-center opacity-75 hover:opacity-100 transition-opacity"
        >
          <MessageSquareText className="w-3.5 h-3.5" />
        </button>

        <motion.button
          type="button"
          onClick={onOrbTap}
          aria-label="المساعد الصوتي جن"
          title={
            active
              ? 'اضغط للتنفيذ الفوري'
              : armed
                ? 'جن في وضع السكون — اتكلم أو اضغط'
                : 'اضغط لتشغيل جن الصوتي'
          }
          whileTap={{ scale: 0.93 }}
          animate={{ scale: activeScale }}
          transition={{ type: 'spring', stiffness: 280, damping: 18 }}
          className="relative rounded-full cursor-pointer select-none focus:outline-none flex items-center justify-center drop-shadow-[0_10px_24px_rgba(0,0,0,0.35)] dark:drop-shadow-[0_10px_26px_rgba(255,255,255,0.18)]"
          style={{ width: orbSize, height: orbSize }}
        >
          <MonochromeOrbCanvas
            volume={volume}
            processing={processing}
            listening={listening}
            isDark={isDark}
            sizePx={orbSize}
          />
        </motion.button>
      </div>
    </div>
  );
}
