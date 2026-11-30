import { percent } from '@/lib/format';
import type { GameRecord } from '@/types';
import { DAY_PART_STARTS, groupBy, hourLabel, inDayPart, ratingGap, tally } from './aggregate';

function colourInsight(games: GameRecord[]) {
  const white = tally(games.filter((g) => g.colour === 'white'));
  const black = tally(games.filter((g) => g.colour === 'black'));
  if (white.n < 4 || black.n < 4 || Math.abs(white.score - black.score) < 10) return [];
  const whiteBetter = white.score > black.score;
  return [
    `You score ${Math.max(white.score, black.score).toFixed(0)}% as ${whiteBetter ? 'White' : 'Black'} but ${Math.min(white.score, black.score).toFixed(0)}% as ${whiteBetter ? 'Black' : 'White'}. Your ${whiteBetter ? 'Black' : 'White'} repertoire needs the most work.`,
  ];
}

function openingInsights(games: GameRecord[]) {
  const openings = groupBy(games, (g) => g.opening + (g.colour === 'white' ? ' (White)' : ' (Black)'))
    .map(([name, list]) => ({ name, ...tally(list) }))
    .filter((o) => o.n >= 3);
  if (!openings.length) return [];
  const best = [...openings].sort((a, b) => b.score - a.score)[0];
  const worst = [...openings].sort((a, b) => a.score - b.score)[0];
  const out: string[] = [];
  if (best.score >= 55) out.push(`Best opening: ${best.name}, ${best.score.toFixed(0)}% from ${best.n} games.`);
  if (worst !== best && worst.score <= 45) out.push(`Weakest opening: ${worst.name}, ${worst.score.toFixed(0)}% from ${worst.n} games. Worth reviewing.`);
  return out;
}

function timeoutInsight(games: GameRecord[]) {
  const losses = games.filter((g) => g.result === 'L');
  if (losses.length < 5) return [];
  const onTime = losses.filter((g) => g.endReason === 'timeout').length;
  return onTime / losses.length >= 0.25 ? [`${percent(onTime, losses.length)}% of your losses are on time. Play faster in the opening.`] : [];
}

/** Compares games started soon after a loss with those after a win. */
function tiltInsight(games: GameRecord[]) {
  const oldestFirst = [...games].sort((a, b) => a.endedAt - b.endedAt);
  const afterWin: GameRecord[] = [];
  const afterLoss: GameRecord[] = [];
  for (let i = 1; i < oldestFirst.length; i++) {
    const previous = oldestFirst[i - 1];
    // Only games in the same sitting.
    if (oldestFirst[i].endedAt - previous.endedAt > 3 * 3600e3) continue;
    if (previous.result === 'W') afterWin.push(oldestFirst[i]);
    else if (previous.result === 'L') afterLoss.push(oldestFirst[i]);
  }
  const won = tally(afterWin);
  const lost = tally(afterLoss);
  return won.n >= 5 && lost.n >= 5 && won.score - lost.score >= 12
    ? [`After a loss you score ${lost.score.toFixed(0)}%, after a win ${won.score.toFixed(0)}%. Take a short break after losing.`]
    : [];
}

function hourInsight(games: GameRecord[]) {
  const slots = DAY_PART_STARTS.map((start) => ({ start, ...tally(inDayPart(games, start)) }))
    .filter((s) => s.n >= 4)
    .sort((a, b) => b.score - a.score);
  if (slots.length < 2) return [];
  const best = slots[0];
  const worst = slots[slots.length - 1];
  if (best.score - worst.score < 15) return [];
  const range = (h: number) => `${hourLabel(h)}–${hourLabel(h + 3)}`;
  return [`You play best ${range(best.start)} (${best.score.toFixed(0)}%) and worst ${range(worst.start)} (${worst.score.toFixed(0)}%).`];
}

function upsetInsight(games: GameRecord[]) {
  const upsets = games.filter((g) => g.result === 'W' && ratingGap(g) >= 100).length;
  return upsets ? [`You beat ${upsets} opponent${upsets > 1 ? 's' : ''} rated 100+ points above you.`] : [];
}

/** Up to five observations about a set of games. */
export function insights(games: GameRecord[]): string[] {
  return [
    ...colourInsight(games),
    ...openingInsights(games),
    ...timeoutInsight(games),
    ...tiltInsight(games),
    ...hourInsight(games),
    ...upsetInsight(games),
  ].slice(0, 5);
}
