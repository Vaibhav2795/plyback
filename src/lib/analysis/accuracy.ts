import type { ReviewedMove } from '@/types';

/** Accuracy (0–100) for one move. Book moves do not count. */
export function moveAccuracy(move: Pick<ReviewedMove, 'classification' | 'loss'>): number | null {
  if (move.classification === 'book') return null;
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * move.loss) - 3.1669 + 1));
}

/**
 * Game accuracy: the average of the arithmetic and harmonic means, so a few very bad
 * moves weigh more than they would in a plain average.
 */
export function meanAccuracy(values: (number | null | undefined)[]): number | null {
  const counted = values.filter((v): v is number => v != null);
  if (!counted.length) return null;
  const mean = counted.reduce((sum, v) => sum + v, 0) / counted.length;
  const harmonic = counted.length / counted.reduce((sum, v) => sum + 1 / Math.max(v, 1), 0);
  return (mean + harmonic) / 2;
}
