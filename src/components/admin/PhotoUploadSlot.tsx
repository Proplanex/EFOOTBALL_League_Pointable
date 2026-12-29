import { useState } from 'react';
import type { MouseEvent } from 'react';
import { Crosshair, Upload } from 'lucide-react';
import { readAndOptimizeImage } from '../../lib/imageUpload';
import { parseFaceFocus, withFaceFocus } from '../../lib/faceFocus';

interface PhotoUploadSlotProps {
  label: string;
  accent: 'gold' | 'cyan';
  value: string;
  onChange: (dataUrl: string) => void;
  onError: (msg: string) => void;
  portrait?: boolean;
}

export function PhotoUploadSlot({
  label,
  accent,
  value,
  onChange,
  onError,
  portrait = false,
}: PhotoUploadSlotProps) {
  const [processing, setProcessing] = useState(false);
  const [showFocusPicker, setShowFocusPicker] = useState(false);
  const borderColor = accent === 'gold' ? 'border-[#F5B700]/40' : 'border-[#00F0FF]/40';
  const fp = parseFaceFocus(value);
  const previewPos = portrait ? `${fp.x}% ${fp.y}%` : '50% 50%';

  const handlePick = async (file: File | undefined) => {
    if (!file) return;
    setProcessing(true);
    try {
      const optimized = await readAndOptimizeImage(file, {
        maxDimension: portrait ? 720 : 320,
        maxBytes: portrait ? 180 * 1024 : 70 * 1024,
        quality: portrait ? 0.8 : 0.82,
      });
      onError('');
      onChange(optimized);
      if (portrait) setShowFocusPicker(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : `Could not load ${label}.`);
    } finally {
      setProcessing(false);
    }
  };

  const handleSetFocusFromClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!value) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.max(0, Math.min(100, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    onChange(withFaceFocus(value, x, y));
  };

  return (
    <div className="rounded-xl bg-[#050811]/70 border border-white/10 p-3 space-y-3">
      <div className="flex items-center gap-3">
        <div
          className={`relative h-14 w-14 rounded-lg border ${borderColor} bg-[#0B1120] overflow-hidden shrink-0 flex items-center justify-center text-[10px] text-slate-500`}
        >
          {value ? (
            <img
              src={value}
              alt={label}
              className="h-full w-full object-cover"
              style={{ objectPosition: previewPos }}
            />
          ) : (
            <Upload className="h-4 w-4 text-slate-500" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1.5 text-xs">
          <p className="text-slate-200 font-medium truncate">{label}</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1 rounded bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20 cursor-pointer">
              {processing ? 'Optimizing...' : value ? 'Change' : 'Upload'}
              <input
                type="file"
                accept="image/*"
                disabled={processing}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.currentTarget.value = '';
                  void handlePick(file);
                }}
                className="hidden"
              />
            </label>
            {portrait && value && !processing && (
              <button
                type="button"
                onClick={() => setShowFocusPicker((prev) => !prev)}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                  showFocusPicker
                    ? 'bg-[#00F0FF]/20 text-[#00F0FF] border border-[#00F0FF]/40'
                    : 'bg-white/[0.06] text-slate-200 hover:bg-white/10 border border-white/10'
                }`}
              >
                <Crosshair className="h-3 w-3" aria-hidden="true" />
                {showFocusPicker ? 'Done' : 'Face Focus'}
              </button>
            )}
            {value && !processing && (
              <button
                type="button"
                onClick={() => {
                  onError('');
                  setShowFocusPicker(false);
                  onChange('');
                }}
                className="text-[11px] text-rose-300 hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {portrait && value && showFocusPicker && (
        <div className="pt-2.5 border-t border-white/[0.08] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-300">Click directly on the player&apos;s face:</span>
            <div className="flex items-center gap-1">
              {[
                { label: 'Top', y: 20 },
                { label: 'Center', y: 45 },
                { label: 'Mid-Low', y: 65 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onChange(withFaceFocus(value, 50, preset.y))}
                  className="rounded px-1.5 py-0.5 bg-white/[0.06] hover:bg-white/15 text-slate-300 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-3 items-center">
            <div className="flex items-center justify-center rounded-lg border border-[#00F0FF]/40 bg-[#0B1120] p-1">
              <div
                onClick={handleSetFocusFromClick}
                className="relative inline-block cursor-crosshair select-none overflow-hidden rounded"
                title="Click on the face to center it everywhere"
              >
                <img
                  src={value}
                  alt="Click face position"
                  className="block max-h-48 max-w-full w-auto h-auto pointer-events-none"
                />
                <span
                  aria-hidden="true"
                  className="absolute h-5 w-5 -ml-2.5 -mt-2.5 rounded-full border-2 border-[#00F0FF] bg-[#00F0FF]/25 shadow-[0_0_0_2px_rgba(5,8,17,0.85)] pointer-events-none"
                  style={{ left: `${fp.x}%`, top: `${fp.y}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[10px] font-mono-tabular text-slate-400">
                Banner preview ({fp.x}%, {fp.y}%)
              </p>
              <div className="h-16 w-full rounded-lg overflow-hidden border border-[#F5B700]/50 bg-[#0B1120]">
                <img
                  src={value}
                  alt="Wide banner preview"
                  className="h-full w-full object-cover"
                  style={{ objectPosition: previewPos }}
                />
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <div className="h-9 w-9 rounded-lg overflow-hidden border border-[#00F0FF]/50 bg-[#0B1120]">
                  <img
                    src={value}
                    alt="Avatar preview"
                    className="h-full w-full object-cover"
                    style={{ objectPosition: previewPos }}
                  />
                </div>
                <span className="text-[10px] text-slate-400">Avatar crop</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
