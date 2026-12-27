import { useState } from 'react';
import { Upload } from 'lucide-react';
import { readAndOptimizeImage } from '../../lib/imageUpload';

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
  const borderColor = accent === 'gold' ? 'border-[#F5B700]/40' : 'border-[#00F0FF]/40';

  const handlePick = async (file: File | undefined) => {
    if (!file) return;
    setProcessing(true);
    try {
      const optimized = await readAndOptimizeImage(file, {
        maxDimension: portrait ? 960 : 640,
      });
      onError('');
      onChange(optimized);
    } catch (err) {
      onError(err instanceof Error ? err.message : `Could not load ${label}.`);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="rounded-xl bg-[#050811]/70 border border-white/10 p-3 flex items-center gap-3">
      <div
        className={`relative h-14 w-14 rounded-lg border ${borderColor} bg-[#0B1120] overflow-hidden shrink-0 flex items-center justify-center text-[10px] text-slate-500`}
      >
        {value ? (
          <img
            src={value}
            alt={label}
            className={`h-full w-full object-cover ${portrait ? 'object-[50%_20%]' : 'object-center'}`}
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
          {value && !processing && (
            <button
              type="button"
              onClick={() => {
                onError('');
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
  );
}
