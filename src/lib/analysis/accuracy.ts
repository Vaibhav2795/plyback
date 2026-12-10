// Accuracy as Lichess computes it (lila: AccuracyPercent.scala), so the numbers can be compared.
import type { ReviewedMove, Side } from '@/types';
import { winPercent } from './winPercent';

/** Lichess caps scores at ±10 pawns before turning them into winning chances; mates count as that cap. */
const WIN_MAX = winPercent(1000);
const WIN_MIN = winPercent(-1000);
const capped = (win: number) => Math.max(WIN_MIN, Math.min(WIN_MAX, win));

/** Accuracy (0–100) for a move that took the mover's winning chances from `before` to `after`. */
export function accuracyFromWin(before: number, after: number): number {
  if (after >= before) return 100;
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * (before - after)) - 3.166924740191411;
  // Lichess's "uncertainty bonus" of one point.
  return Math.max(0, Math.min(100, raw + 1));
}

/** Accuracy (0–100) for one move, as Lichess counts it. Book moves do not count here (see habits). */
export function moveAccuracy(move: Pick<ReviewedMove, 'classification' | 'loss'>): number | null {
  if (move.classification === 'book') return null;
  return accuracyFromWin(100, 100 - move.loss);
}

/** The plain average of the arithmetic and harmonic means, for figures pooled across many games. */
export function meanAccuracy(values: (number | null | undefined)[]): number | null {
  const counted = values.filter((v): v is number => v != null);
  if (!counted.length) return null;
  const mean = counted.reduce((sum, v) => sum + v, 0) / counted.length;
  return (mean + harmonicMean(counted)) / 2;
}

const harmonicMean = (values: number[]) => values.length / values.reduce((sum, v) => sum + 1 / Math.max(v, 1), 0);

function standardDeviation(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  return Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length);
}

/**
 * How much each move should weigh: the spread of White's winning chances in a window of
 * positions around it, between 0.5 and 12. Moves in sharp, swinging stretches count more than
 * moves in a quiet or already decided position. One weight per move.
 */
export function volatilityWeights(whiteWins: (number | null)[]): number[] {
  const moves = whiteWins.length - 1;
  if (moves < 1) return [];
  const size = Math.max(2, Math.min(8, Math.floor(moves / 10)));
  const first = whiteWins.slice(0, size);
  const windows = [...Array.from({ length: Math.max(0, size - 2) }, () => first)];
  for (let start = 0; start + size <= whiteWins.length; start++) windows.push(whiteWins.slice(start, start + size));
  return windows.slice(0, moves).map((window) => {
    const known = window.filter((v): v is number => v != null);
    return Math.max(0.5, Math.min(12, standardDeviation(known)));
  });
}

/**
 * Game accuracy for the moves passing `include`, as Lichess computes it: the mean of a
 * volatility-weighted average and the harmonic mean of the move accuracies. Every rated move can
 * count, book and forced ones included; moves not yet rated are left out.
 */
export function gameAccuracy(
  moves: { color: Side }[],
  rated: (Pick<ReviewedMove, 'before' | 'after'> | null | undefined)[],
  include: (index: number) => boolean = () => true,
): number | null {
  // White's winning chances at each position, from the moves rated on either side of it.
  const whiteWins: (number | null)[] = Array.from({ length: moves.length + 1 }, () => null);
  moves.forEach((move, i) => {
    const rating = rated[i];
    if (!rating) return;
    const white = (win: number) => capped(move.color === 'w' ? win : 100 - win);
    whiteWins[i] = white(rating.before);
    whiteWins[i + 1] = white(rating.after);
  });
  const weights = volatilityWeights(whiteWins);
  const counted: { accuracy: number; weight: number }[] = [];
  moves.forEach((move, i) => {
    const rating = rated[i];
    if (!rating || !include(i)) return;
    const before = whiteWins[i] as number;
    const after = whiteWins[i + 1] as number;
    const accuracy = move.color === 'w' ? accuracyFromWin(before, after) : accuracyFromWin(100 - before, 100 - after);
    counted.push({ accuracy, weight: weights[i] ?? 0.5 });
  });
  if (!counted.length) return null;
  const weighted = counted.reduce((sum, c) => sum + c.accuracy * c.weight, 0) / counted.reduce((sum, c) => sum + c.weight, 0);
  return (weighted + harmonicMean(counted.map((c) => c.accuracy))) / 2;
}
