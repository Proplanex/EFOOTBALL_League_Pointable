export interface FaceFocusPoint {
  /** Horizontal focal point percentage (0..100). */
  x: number;
  /** Vertical focal point percentage (0..100). */
  y: number;
  /** True when the URL contains an explicit saved `#fp=X,Y` focal point. */
  explicit: boolean;
}

export const DEFAULT_FACE_FOCUS: FaceFocusPoint = {
  x: 50,
  y: 45,
  explicit: false,
};

const FP_HASH_RE = /#fp=(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)$/i;

function clampPct(val: number): number {
  if (!Number.isFinite(val)) return 50;
  return Math.max(0, Math.min(100, Math.round(val)));
}

/** Extracts an optional saved `#fp=X,Y` focal point from a photo URL. */
export function parseFaceFocus(src: string): FaceFocusPoint {
  if (!src) return DEFAULT_FACE_FOCUS;
  const match = src.match(FP_HASH_RE);
  if (!match) return DEFAULT_FACE_FOCUS;
  return {
    x: clampPct(Number(match[1])),
    y: clampPct(Number(match[2])),
    explicit: true,
  };
}

/** Removes any `#fp=X,Y` focal point suffix from a photo URL. */
export function stripFaceFocus(src: string): string {
  if (!src) return '';
  return src.replace(FP_HASH_RE, '');
}

/** Encodes a saved `#fp=X,Y` focal point into a photo URL (ignored by browsers/CDNs when fetching). */
export function withFaceFocus(src: string, x: number, y: number): string {
  const base = stripFaceFocus(src).trim();
  if (!base) return '';
  return `${base}#fp=${clampPct(x)},${clampPct(y)}`;
}

/** Returns CSS `object-position` string (`"X% Y%"`) for a photo URL. */
export function getFaceObjectPosition(src: string, fallback = '50% 45%'): string {
  const fp = parseFaceFocus(src);
  return fp.explicit ? `${fp.x}% ${fp.y}%` : fallback;
}
