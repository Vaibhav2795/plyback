// "Find a better move": which moves are quizzed and how an attempt is judged.
import { LOSS_THRESHOLDS } from '@/lib/constants';
import { winPercent } from '@/lib/analysis/winPercent';
import { playUci, toUci } from '@/lib/chess/moves';
import { isOwnGame } from '@/lib/stats/records';
import type { EngineEval, Review, VerboseMove } from '@/types';

/** In your own games only your mistakes are quizzed; elsewhere, both sides'. */
export function isPracticeMove(review: Review, index: number, user: string): boolean {
  const rating = review.rated[index];
  if (!rating || (rating.classification !== 'mistake' && rating.classification !== 'blunder') || !review.evals[index]?.best) return false;
  return !isOwnGame(review.record, user) || review.moves[index].color === review.record.colour[0];
}

export interface Verdict {
  solved: boolean;
  message: string;
}

/** An immediate verdict where no engine is needed, or null. */
export function quickVerdict(review: Review, index: number, move: VerboseMove): Verdict | null {
  const uci = toUci(move);
  if (uci === review.evals[index].best || move.san.includes('#')) return { solved: true, message: `${move.san} is the best move. Well found!` };
  if (uci === toUci(review.moves[index])) return { solved: false, message: `${move.san} is what was played in the game. Look for something else.` };
  return null;
}

/** Judges a move from the engine's evaluation of the position after it. */
export function judgedVerdict(review: Review, index: number, move: VerboseMove, after: EngineEval): Verdict {
  const sign = move.color === 'w' ? 1 : -1;
  const loss = Math.max(0, winPercent(sign * review.evals[index].cp) - winPercent(sign * after.cp));
  if (loss < LOSS_THRESHOLDS.good) {
    const best = playUci(review.fens[index], review.evals[index].best);
    return { solved: true, message: `${move.san} works too.${best ? ` The engine slightly prefers ${best.san}.` : ''}` };
  }
  const better = loss < review.rated[index].loss - LOSS_THRESHOLDS.good;
  return {
    solved: false,
    message: better ? `${move.san} is better than the game move, but there is something stronger.` : `Not quite: ${move.san} also gives too much away.`,
  };
}
