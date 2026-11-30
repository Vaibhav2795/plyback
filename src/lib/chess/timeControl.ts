import { capitalize } from '@/lib/format';

/** "blitz" → "Blitz". */
export const timeControlLabel = (timeClass: string) => capitalize(timeClass);

/** The PGN TimeControl header in words: "10 min", "3 min + 2 s" or "1 day per move". */
export function describeTimeControl(header: string | undefined, timeClass: string): string {
  const [baseText, incrementText] = (header ?? '').split('+');
  const base = Number(baseText);
  if (timeClass === 'daily') return `${Math.round(base / 86400) || 1} day per move`;
  const main = base >= 60 ? `${base / 60} min` : `${base} s`;
  return Number(incrementText) ? `${main} + ${Number(incrementText)} s` : main;
}

/** Speed category from a PGN, using estimated game length (base + 40 increments). */
export function timeClassFromHeaders(head: Record<string, string>): string {
  const control = head.TimeControl ?? '';
  const base = Number(control.split('+')[0]) || 0;
  const estimate = base + 40 * (Number(control.split('+')[1]) || 0);
  if (control.includes('/') || (head.Event ?? '').toLowerCase().includes('daily')) return 'daily';
  if (!base) return 'rapid';
  if (estimate < 180) return 'bullet';
  if (estimate < 600) return 'blitz';
  return estimate < 1800 ? 'rapid' : 'classical';
}
