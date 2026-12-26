import { createContext, useContext, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ZoomState {
  src: string;
  caption: string;
}

interface PhotoZoomContextValue {
  openZoom: (src: string, caption: string) => void;
}

const PhotoZoomContext = createContext<PhotoZoomContextValue>({
  openZoom: () => {},
});

export function usePhotoZoom() {
  return useContext(PhotoZoomContext);
}

export function PhotoZoomProvider({ children }: { children: ReactNode }) {
  const [zoom, setZoom] = useState<ZoomState | null>(null);

  return (
    <PhotoZoomContext.Provider value={{ openZoom: (src, caption) => setZoom({ src, caption }) }}>
      {children}
      {zoom && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zoom.caption || 'Photo preview'}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setZoom(null)}
        >
          <div
            className="relative glass-panel rounded-2xl border border-[#00F0FF]/45 p-4 max-w-sm w-full space-y-3 shadow-[0_0_40px_rgba(0,240,255,0.25)]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setZoom(null)}
              aria-label="Close photo preview"
              className="absolute top-3 right-3 h-8 w-8 rounded-full bg-black/70 border border-white/20 text-white flex items-center justify-center hover:bg-white/20 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            <img
              src={zoom.src}
              alt={zoom.caption}
              referrerPolicy="no-referrer"
              className="w-full max-h-80 rounded-xl object-cover bg-[#050811] border border-white/10"
            />
            {zoom.caption && (
              <p className="text-center font-display text-lg font-bold text-[#00F0FF]">
                {zoom.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </PhotoZoomContext.Provider>
  );
}
