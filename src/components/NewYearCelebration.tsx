import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { FireworksCanvas } from './FireworksCanvas';

// Asia/Dhaka (UTC+6) timestamps for New Year 2027
const COUNTDOWN_START_MS = Date.parse('2026-12-31T00:00:00+06:00');
const NEW_YEAR_MIDNIGHT_MS = Date.parse('2027-01-01T00:00:00+06:00');
const CELEBRATION_END_MS = Date.parse('2027-01-04T00:00:00+06:00');

function formatCountdown(remainingMs: number) {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return {
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
  };
}

export function NewYearCelebration() {
  const [nowMs, setNowMs] = useState(() => Date.now());
  // Strictly in-memory dismissal so the pop-up shows again whenever the app opens during the 3 days
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const showCountdown = nowMs >= COUNTDOWN_START_MS && nowMs < NEW_YEAR_MIDNIGHT_MS;
  const isCelebrationWindow = nowMs >= NEW_YEAR_MIDNIGHT_MS && nowMs < CELEBRATION_END_MS;
  const showModal = isCelebrationWindow && !dismissed;

  const { hours, minutes, seconds } = formatCountdown(NEW_YEAR_MIDNIGHT_MS - nowMs);

  const handleClose = () => {
    setDismissed(true);
  };

  if (!showCountdown && !showModal) {
    return null;
  }

  return (
    <>
      {showCountdown && (
        <div className="mb-6 rounded-2xl p-[1px] bg-gradient-to-r from-[#F5B700]/70 via-[#00F0FF]/40 to-[#00F0FF]/70 shadow-[0_0_24px_rgba(0,240,255,0.12)]">
          <div className="rounded-[15px] bg-[#0B1120]/95 backdrop-blur-md px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-slate-100">
              <Sparkles className="h-4 w-4 text-[#F5B700] shrink-0" aria-hidden="true" />
              <span>
                Counting down to <strong className="text-[#F5B700]">2027</strong> · Midnight BST
              </span>
            </div>

            <div
              aria-label={`${hours} hours ${minutes} minutes ${seconds} seconds until 2027`}
              className="flex items-center gap-1.5 font-mono-tabular text-sm sm:text-base font-bold text-white ml-auto"
            >
              <span className="rounded-lg bg-white/[0.06] border border-white/10 px-2.5 py-1">
                {hours}
                <span className="ml-0.5 text-[10px] font-medium text-slate-400">H</span>
              </span>
              <span className="text-[#F5B700]">:</span>
              <span className="rounded-lg bg-white/[0.06] border border-white/10 px-2.5 py-1">
                {minutes}
                <span className="ml-0.5 text-[10px] font-medium text-slate-400">M</span>
              </span>
              <span className="text-[#00F0FF]">:</span>
              <span className="rounded-lg bg-white/[0.06] border border-white/10 px-2.5 py-1">
                {seconds}
                <span className="ml-0.5 text-[10px] font-medium text-slate-400">S</span>
              </span>
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-year-2027-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#050811]/80 backdrop-blur-md p-4"
        >
          <FireworksCanvas />

          <div className="relative z-10 w-full max-w-lg rounded-3xl p-[1.5px] bg-gradient-to-br from-[#F5B700] via-[#F5B700]/40 to-[#00F0FF] shadow-[0_0_60px_rgba(245,183,0,0.22),0_0_90px_rgba(0,240,255,0.18)]">
            <div className="relative rounded-[22.5px] bg-[#0B1120]/95 px-6 py-9 sm:px-10 sm:py-11 text-center overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-48 w-72 rounded-full bg-[#F5B700]/15 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 right-0 h-44 w-44 rounded-full bg-[#00F0FF]/15 blur-3xl"
              />

              <button
                type="button"
                onClick={handleClose}
                aria-label="Close Happy New Year message"
                className="absolute top-4 right-4 h-8 w-8 rounded-full border border-white/15 bg-white/[0.04] flex items-center justify-center text-slate-300 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="relative mx-auto mb-5 h-20 w-20 rounded-full p-[2px] bg-gradient-to-br from-[#F5B700] to-[#00F0FF] shadow-[0_0_28px_rgba(0,240,255,0.28)]">
                <div className="h-full w-full rounded-full bg-[#050811] flex items-center justify-center p-3">
                  <img
                    src="/assets/aistudio/Gemini_Generated_Image_8c71eff7.png"
                    alt="eFootball Hub emblem"
                    className="h-full w-full object-contain"
                  />
                </div>
              </div>

              <p className="relative inline-block text-[11px] font-mono-tabular font-semibold uppercase tracking-[0.22em] text-[#F5B700] mb-3">
                Jan 1, 2027 · 12:00 AM BST
              </p>

              <h2
                id="new-year-2027-title"
                className="relative font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.05]"
              >
                Happy New Year{' '}
                <span className="block text-[#F5B700] drop-shadow-[0_0_18px_rgba(245,183,0,0.45)]">
                  2027
                </span>
              </h2>

              <p className="relative mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-sm mx-auto">
                Wishing every manager, player, and fan of eFootball Hub a winning year ahead — see
                you on the pitch!
              </p>

              <button
                type="button"
                onClick={handleClose}
                className="relative mt-7 inline-flex items-center justify-center gap-2 rounded-xl bg-[#00F0FF] px-6 py-3 text-sm font-semibold text-[#050811] shadow-[0_0_24px_rgba(0,240,255,0.35)] hover:bg-[#4DF5FF] transition-colors cursor-pointer"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Enter Tournament Hub
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
