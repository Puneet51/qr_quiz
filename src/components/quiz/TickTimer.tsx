'use client';

import { useEffect, useRef, useState } from 'react';
import { Clock, Volume2, VolumeX } from 'lucide-react';

interface TickTimerProps {
  expiresAt: string;
  isActive: boolean;
  onExpire: () => void;
}

export default function TickTimer({
  expiresAt,
  isActive,
  onExpire,
}: TickTimerProps) {
  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    const diff = Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000);
    return Math.max(0, diff);
  });
  const [isMuted, setIsMuted] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastTickSecondRef = useRef<number | null>(null);
  const hasExpiredRef = useRef(false);

  // Synthesize crisp "tik-tik" clock pulse via Web Audio API
  function playTickSound(urgent: boolean) {
    if (isMuted || typeof window === 'undefined') return;

    try {
      if (!audioCtxRef.current) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        audioCtxRef.current = new AudioCtx();
      }

      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      // Higher, sharper tick during final 5 seconds
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(urgent ? 1150 : 850, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(
        urgent ? 450 : 300,
        ctx.currentTime + 0.045
      );

      gain.gain.setValueAtTime(0.22, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.055);
    } catch {
      // Ignore autoplay restrictions if device audio is locked
    }
  }

  useEffect(() => {
    if (!isActive) return;

    const targetMs = new Date(expiresAt).getTime();

    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
      setSecondsLeft(remaining);

      if (remaining > 0 && lastTickSecondRef.current !== remaining) {
        lastTickSecondRef.current = remaining;
        playTickSound(remaining <= 5);
      }

      if (remaining <= 0 && !hasExpiredRef.current) {
        hasExpiredRef.current = true;
        clearInterval(interval);
        onExpire();
      }
    }, 200);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiresAt, isActive, isMuted]);

  const isUrgent = secondsLeft <= 5;

  return (
    <div className="flex items-center gap-2">
      <div
        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border font-mono text-sm font-bold transition-colors ${
          isUrgent
            ? 'bg-red-500/15 border-red-500/40 text-red-400 animate-pulse'
            : 'bg-zinc-950 border-zinc-800 text-indigo-300'
        }`}
      >
        <Clock className="w-4 h-4" />
        <span>{secondsLeft}s</span>
      </div>

      <button
        type="button"
        onClick={() => setIsMuted((prev) => !prev)}
        aria-label={isMuted ? 'Unmute timer sound' : 'Mute timer sound'}
        className="p-2 rounded-full bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
      >
        {isMuted ? (
          <VolumeX className="w-4 h-4 text-zinc-500" />
        ) : (
          <Volume2 className="w-4 h-4 text-indigo-400" />
        )}
      </button>
    </div>
  );
}