/** Whole-number percentage of a out of b, or 0 when b is 0. */
export const percent = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/** Upper-cases the first letter. */
export const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : '');

/** "1 game" / "2 games". */
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** "29 Nov" in the visitor's locale. */
export const shortDate = (time: number) => new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** "29 Nov 2026" in the visitor's locale. */
export const longDate = (time: number) => new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** "29 Nov 26" in the visitor's locale. */
export const compactDate = (time: number) => new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' });

/** "Sept 2020". */
export const monthYear = (time: number) => new Date(time).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

const DAY = 86_400_000;
const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0);

/** "Today", "Yesterday", "3d ago" within a week, then "29 Nov" this year or "29 Jan 2025" before. */
export function relativeDay(time: number, now = Date.now()) {
  const days = Math.round((startOfDay(now) - startOfDay(time)) / DAY);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(time).getFullYear() === new Date(now).getFullYear() ? shortDate(time) : longDate(time);
}

/** A day heading: "Today", "Yesterday", then "27 Nov" this year or "27 Nov 2025" before. */
export function dayLabel(time: number, now = Date.now()) {
  const days = Math.round((startOfDay(now) - startOfDay(time)) / DAY);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return new Date(time).getFullYear() === new Date(now).getFullYear() ? shortDate(time) : longDate(time);
}

/** The local calendar day of a time, for grouping: "2026-11-29". */
export const dayKey = (time: number) => {
  const d = new Date(time);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** "29 Nov 2026, 14:05" in the visitor's locale. */
export const dateTime = (time: number) =>
  new Date(time).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
