import type { ParsedPgn } from '@/types';

/** "1:05", "1:02:03", or "0:09.5" under twenty seconds. */
export function formatClock(seconds: number | null | undefined): string {
  if (seconds == null) return '';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes >= 60) return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${String(Math.floor(rest)).padStart(2, '0')}`;
  const shown = seconds < 20 ? rest.toFixed(1) : String(Math.floor(rest));
  return `${minutes}:${(rest < 10 ? '0' : '') + shown}`;
}

/** Seconds spent on move i, or null when the game has no clock data. */
export function timeSpent(game: Pick<ParsedPgn, 'clocks' | 'baseTime' | 'increment'>, i: number): number | null {
  const after = game.clocks[i];
  if (after == null) return null;
  const before = i >= 2 ? game.clocks[i - 2] : game.baseTime;
  return before == null ? null : Math.max(0, before - after + (i >= 2 ? game.increment : 0));
}
