import { useEffect, useState } from 'react';

interface OpeningSplashProps {
  onFinish: () => void;
}

export function OpeningSplash({ onFinish }: OpeningSplashProps) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const exitDelay = prefersReduced ? 350 : 2650;
    const doneDelay = prefersReduced ? 600 : 3150;

    const exitTimer = window.setTimeout(() => setExiting(true), exitDelay);
    const doneTimer = window.setTimeout(() => onFinish(), doneDelay);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  const handleSkip = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => onFinish(), 320);
  };

  return (
    <div
      role="status"
      aria-label="Loading eFootball Hub"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#050811] transition-opacity duration-500 ease-out ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Ambient stadium radial glow */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(55% 45% at 50% 42%, rgba(0, 240, 255, 0.16), transparent 68%), radial-gradient(40% 35% at 72% 65%, rgba(245, 183, 0, 0.12), transparent 72%)',
        }}
      />

      {/* Diagonal eFootball-style kinetic light slashes */}
      <div
        aria-hidden="true"
        className="ef-slash-cyan pointer-events-none absolute -top-24 -bottom-24 left-[8%] w-40 sm:w-56 bg-gradient-to-b from-transparent via-[#00F0FF]/50 to-transparent"
      />
      <div
        aria-hidden="true"
        className="ef-slash-gold pointer-events-none absolute -top-24 -bottom-24 right-[10%] w-32 sm:w-48 bg-gradient-to-b from-transparent via-[#F5B700]/45 to-transparent"
      />
      <div
        aria-hidden="true"
        className="ef-slash-cyan pointer-events-none absolute -top-24 -bottom-24 left-[28%] w-1.5 bg-gradient-to-b from-transparent via-[#00F0FF]/80 to-transparent"
      />

      {/* Subtle stadium pitch center-circle geometry */}
      <svg
        aria-hidden="true"
        viewBox="0 0 600 600"
        className="pointer-events-none absolute h-[520px] w-[520px] sm:h-[680px] sm:w-[680px] opacity-[0.07]"
      >
        <circle cx="300" cy="300" r="210" fill="none" stroke="#00F0FF" strokeWidth="1.5" />
        <circle cx="300" cy="300" r="145" fill="none" stroke="#F5B700" strokeWidth="1" strokeDasharray="8 10" />
        <line x1="0" y1="300" x2="600" y2="300" stroke="#00F0FF" strokeWidth="1" />
      </svg>

      {/* Skip button */}
      <button
        type="button"
        onClick={handleSkip}
        className="absolute top-5 right-5 z-20 min-h-[40px] px-4 rounded-lg border border-white/15 bg-white/[0.04] text-xs font-medium text-slate-300 hover:border-[#00F0FF]/50 hover:text-white transition-colors cursor-pointer"
      >
        Skip
      </button>

      {/* Center Emblem & Wordmark */}
      <div className="relative z-10 flex flex-col items-center text-center px-6">
        <div className="relative flex items-center justify-center mb-6">
          <div
            aria-hidden="true"
            className="ef-ring-pulse absolute h-24 w-24 sm:h-28 sm:w-28 rounded-full border-2 border-[#00F0FF]/70"
          />
          <div className="ef-emblem-in relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-2xl border border-[#00F0FF]/40 bg-[#0B1120]/90 shadow-[0_0_55px_-10px_rgba(0,240,255,0.55)] overflow-hidden p-3">
            <div
              aria-hidden="true"
              className="ef-light-sweep absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/35 to-transparent"
            />
            <img
              src="/assets/aistudio/Gemini_Generated_Image_8c71eff7.png"
              alt="eFootball Hub logo"
              className="ef-logo-spin-3x relative z-10 h-full w-full object-contain"
            />
          </div>
        </div>

        <h1 className="ef-wordmark-in font-display font-bold text-4xl sm:text-6xl tracking-wide text-white leading-none">
          eFootball <span className="text-[#00F0FF]">Hub</span>
        </h1>

        {/* Loading bar */}
        <div className="ef-subtitle-in mt-8 w-56 sm:w-72 space-y-2">
          <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/10">
            <div className="ef-bar-fill h-full w-full rounded-full bg-gradient-to-r from-[#00F0FF] via-[#4DF5FF] to-[#F5B700]" />
          </div>
          <p className="text-[11px] font-mono-tabular text-slate-400">
            Entering Matchday Hub
          </p>
        </div>
      </div>
    </div>
  );
}
