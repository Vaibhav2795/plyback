// Overview calculations: pure functions over a list of games.
import type { GameRecord, Result } from '@/types';

export interface Tally {
  w: number;
  d: number;
  l: number;
  n: number;
  /** Percentage score: a draw counts half. */
  score: number;
}

/** Wins, draws, losses and score. */
export function tally(games: GameRecord[]): Tally {
  const t = { w: 0, d: 0, l: 0, n: games.length, score: 0 };
  for (const game of games) t[game.result.toLowerCase() as 'w' | 'd' | 'l']++;
  t.score = t.n ? ((t.w + t.d / 2) / t.n) * 100 : 0;
  return t;
}

/** Groups games by a key, largest group first. */
export function groupBy(games: GameRecord[], key: (game: GameRecord) => string): [string, GameRecord[]][] {
  const groups = new Map<string, GameRecord[]>();
  for (const game of games) {
    const k = key(game);
    const list = groups.get(k);
    if (list) list.push(game);
    else groups.set(k, [game]);
  }
  return [...groups].sort((a, b) => b[1].length - a[1].length);
}

/** Leaves out variants. */
export const standardGames = (games: GameRecord[]) => games.filter((g) => g.rules === 'chess');

/** Average of the site's own accuracy figures, over the games that have one. */
export function averageAccuracy(games: GameRecord[]): number | null {
  const rated = games.filter((g) => g.accuracy != null);
  return rated.length ? rated.reduce((sum, g) => sum + (g.accuracy as number), 0) / rated.length : null;
}

/** Longest and current winning runs. `games` must be newest first. */
export function winStreaks(games: GameRecord[]) {
  let longest = 0;
  let run = 0;
  for (let i = games.length - 1; i >= 0; i--) {
    run = games[i].result === 'W' ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  const firstOther = games.findIndex((g) => g.result !== 'W');
  return { longest, current: firstOther < 0 ? games.length : firstOther };
}

const SPEED_ORDER = ['rapid', 'blitz', 'bullet', 'classical', 'daily'];
/** Speeds to show: those with a rating or games, and those actually played. */
export function speedsFor(games: GameRecord[], hasRating: (speed: string) => boolean) {
  const shown = SPEED_ORDER.filter((s) => hasRating(s) || games.some((g) => g.timeClass === s));
  return { shown, played: shown.filter((s) => games.some((g) => g.timeClass === s)) };
}

/** The speed with the most games. */
export const mostPlayed = (games: GameRecord[], speeds: string[]) =>
  [...speeds].sort((a, b) => games.filter((g) => g.timeClass === b).length - games.filter((g) => g.timeClass === a).length)[0];

/** How games of one result ended, most common first. */
export const endingCounts = (games: GameRecord[], result: Result) =>
  groupBy(
    games.filter((g) => g.result === result),
    (g) => g.endReason,
  ).map(([reason, list]) => ({ reason, count: list.length }));

/** Opponent’s rating minus the player’s. */
export const ratingGap = (game: GameRecord) => Number(game.opponentRating) - Number(game.rating);

const GAP_BUCKETS: { label: string; range: string; test: (gap: number) => boolean }[] = [
  { label: 'Much stronger', range: '+100 or more', test: (d) => d >= 100 },
  { label: 'Stronger', range: '+25 to +99', test: (d) => d >= 25 && d < 100 },
  { label: 'Similar', range: 'within ±24', test: (d) => d > -25 && d < 25 },
  { label: 'Weaker', range: '−25 to −99', test: (d) => d <= -25 && d > -100 },
  { label: 'Much weaker', range: '−100 or more', test: (d) => d <= -100 },
];
/** Record against each band of rating gap. */
export const opponentStrength = (games: GameRecord[]) =>
  GAP_BUCKETS.map(({ label, range, test }) => ({ label, range, tally: tally(games.filter((g) => test(ratingGap(g)))) }));

export interface Slot {
  label: string;
  full: string;
  tally: Tally;
  best?: boolean;
}

/** Highlights the best-scoring slot that has at least three games. */
function markBest(slots: Slot[]): Slot[] {
  const best = slots.filter((s) => s.tally.n >= 3).sort((a, b) => b.tally.score - a.tally.score)[0];
  return slots.map((s) => (s === best ? { ...s, best: true } : s));
}

export const DAY_PART_STARTS = [0, 3, 6, 9, 12, 15, 18, 21];
/** "09:00" for 9. */
export const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
/** Games that ended within the three hours from `start`, in local time. */
export const inDayPart = (games: GameRecord[], start: number) =>
  games.filter((g) => {
    const hour = new Date(g.endedAt).getHours();
    return hour >= start && hour < start + 3;
  });

/** Record in each three-hour slot. */
export const byTimeOfDay = (games: GameRecord[]) =>
  markBest(DAY_PART_STARTS.map((h) => ({ label: hourLabel(h), full: `${hourLabel(h)}–${hourLabel(h + 3)}`, tally: tally(inDayPart(games, h)) })));

/** Record on each weekday. */
export const byWeekday = (games: GameRecord[]) =>
  markBest(
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, i) => ({
      label: day,
      full: day,
      tally: tally(games.filter((g) => (new Date(g.endedAt).getDay() + 6) % 7 === i)),
    })),
  );

/** Highest-rated opponents beaten. */
export const bestWins = (games: GameRecord[], limit = 5) =>
  games
    .filter((g) => g.result === 'W')
    .sort((a, b) => Number(b.opponentRating) - Number(a.opponentRating))
    .slice(0, limit);

/** Records against each opponent, most-played first, filtered by name. */
export function headToHead(games: GameRecord[], query: string, limit = 8) {
  const byOpponent = new Map<string, { name: string; games: GameRecord[] }>();
  for (const game of games) {
    const key = game.opponent.toLowerCase();
    const entry = byOpponent.get(key) ?? { name: game.opponent, games: [] };
    entry.games.push(game);
    byOpponent.set(key, entry);
  }
  const wanted = query.trim().toLowerCase();
  return [...byOpponent.values()]
    .sort((a, b) => b.games.length - a.games.length || b.games[0].endedAt - a.games[0].endedAt)
    .filter((o) => !wanted || o.name.toLowerCase().includes(wanted))
    .slice(0, limit);
}

export interface GameFilterValues {
  query: string;
  speed: string;
  result: string;
  colour: string;
}
export const NO_FILTERS: GameFilterValues = { query: '', speed: '', result: '', colour: '' };

/** Applies the Games tab filters. */
export function filterGames(games: GameRecord[], filters: GameFilterValues): GameRecord[] {
  const query = filters.query.trim().toLowerCase();
  return games.filter(
    (g) =>
      (!filters.speed || g.timeClass === filters.speed) &&
      (!filters.result || g.result === filters.result) &&
      (!filters.colour || g.colour === filters.colour) &&
      (!query || g.opponent.toLowerCase().includes(query) || g.opening.toLowerCase().includes(query)),
  );
}
