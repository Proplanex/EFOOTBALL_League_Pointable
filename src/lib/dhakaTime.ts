export const DHAKA_TZ = 'Asia/Dhaka';

/**
 * Returns YYYY-MM-DD normalized strictly in Asia/Dhaka timezone.
 */
export function getDhakaDateString(date: Date = new Date(), offsetDays = 0): string {
  const base = new Date(date.getTime() + offsetDays * 86_400_000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: DHAKA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(base);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '12';
  const d = parts.find((p) => p.type === 'day')?.value ?? '26';
  return `${y}-${m}-${d}`;
}

/**
 * Normalizes any ISO or YYYY-MM-DD string to YYYY-MM-DD in Asia/Dhaka.
 */
export function normalizeDhakaDate(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return getDhakaDateString();
  }
  return getDhakaDateString(parsed);
}

/**
 * Returns HH:mm:ss string for live Asia/Dhaka clock display.
 */
export function getDhakaClockString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: DHAKA_TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

/**
 * Formats a YYYY-MM-DD date string into a readable label (e.g. Sat, 26 Dec 2026).
 */
export function formatDhakaDateLabel(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const utc = new Date(Date.UTC(y, m - 1, d, 6, 0, 0));
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: DHAKA_TZ,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(utc);
}
