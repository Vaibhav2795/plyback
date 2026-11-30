import { WIN_PERCENT_K } from '@/lib/constants';
import type { EngineEval } from '@/types';
import type { Side } from '@/types/chess';

/**
 * Winning chances (0–100) for a centipawn score: a logistic curve, so the same swing
 * matters a lot near equality and hardly at all in a decided position.
 */
export const winPercent = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-WIN_PERCENT_K * cp)) - 1);

/** Converts a side-to-move engine score to White's point of view. */
export function toWhiteScore(score: { type: 'cp' | 'mate'; value: number }, turn: Side): Pick<EngineEval, 'cp' | 'mate'> {
  const sign = turn === 'w' ? 1 : -1;
  if (score.type === 'cp') return { cp: score.value * sign, mate: null };
  // Mates outrank any centipawn score, and shorter mates outrank longer ones.
  const cp = score.value > 0 ? 10000 - score.value * 10 : -10000 - score.value * 10;
  return { cp: cp * sign, mate: score.value * sign };
}

/** "+1.3", "-M2", "1-0" — or empty when there is no evaluation. */
export function formatEval(evaluation: Pick<EngineEval, 'cp' | 'mate'> | null | undefined): string {
  if (!evaluation) return '';
  const { cp, mate } = evaluation;
  if (mate === 0) return cp > 0 ? '1-0' : '0-1';
  if (mate != null) return (mate > 0 ? 'M' : '-M') + Math.abs(mate);
  return (cp > 0 ? '+' : '') + (cp / 100).toFixed(1);
}
