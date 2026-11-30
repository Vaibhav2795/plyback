// The phone layout's coaching card in a few words: the verdict, one sentence of why, and the
// better move. Uses the same explanations as the desktop Insights panel, cut down.
import { accuracyOf } from '@/lib/analysis/turningPoints';
import { reasons, whatWentWrong } from '@/lib/analysis/explain';
import { formatEval } from '@/lib/analysis/winPercent';
import { moveNumber, playUci, toUci } from '@/lib/chess/moves';
import { CLASSIFICATIONS, ERROR_CLASSES } from '@/lib/constants';
import { endReasonLabel } from '@/lib/stats/records';
import type { Classification, Review } from '@/types';

/** Small text markers in the move strip. */
export const MOVE_MARKS: Partial<Record<Classification, string>> = { best: '!', inaccuracy: '?!', mistake: '?', blunder: '??' };

export interface MoveCoach {
  classification: Classification;
  /** "Mistake · 12…Nf6". */
  title: string;
  /** "+0.4 → −1.8". */
  change: string;
  text: string;
  /** The engine's move, when it differs from the one played. */
  better: string | null;
}

const mateFor = (mate: number | null, sign: number) => (mate != null && mate * sign > 0 ? mate * sign : null);
const minus = (text: string) => text.replace(/^-/, '−');

/** The card for the move that led to `ply`, or null before the engine has rated it. */
export function coachFor(review: Review, ply: number): MoveCoach | null {
  const index = ply - 1;
  const rating = review.rated[index];
  const move = review.moves[index];
  if (!rating || !move) return null;
  const fen = review.fens[index];
  const before = review.evals[index];
  const after = review.evals[index + 1];
  const sign = move.color === 'w' ? 1 : -1;
  const { classification } = rating;
  let text = '';
  try {
    if (classification === 'book') text = `A standard move in the ${review.record.opening}.`;
    else if (ERROR_CLASSES.includes(classification))
      text = whatWentWrong({ fen, after: review.fens[index + 1], move, evalBefore: before, evalAfter: after, rating })[0] ?? '';
    else {
      const uci = toUci(move);
      const isBest = uci === before.best;
      text =
        reasons(fen, uci, {
          mate: isBest ? mateFor(before.mate, sign) : null,
          pv: isBest ? before.pv : [uci, ...after.pv],
          cp: sign * (isBest ? before.cp : after.cp),
        })[0] ?? '';
    }
  } catch {
    // The verdict alone still helps.
  }
  const best = playUci(fen, before?.best);
  // As on the board: no better move for moves that are already best, excellent, forced or book.
  const showBetter = best && best.san !== move.san && !['best', 'excellent', 'forced', 'book'].includes(classification);
  return {
    classification,
    title: `${CLASSIFICATIONS[classification].label} · ${moveNumber(index)}${move.san}`,
    change: before && after ? `${minus(formatEval(before))} → ${minus(formatEval(after))}` : '',
    text,
    better: showBetter ? best.san : null,
  };
}

/** Before move 1: who played, how it ended, and the player's accuracy once known. */
export function gameIntro(review: Review) {
  const { record } = review;
  const { white, black } = record.source;
  const result = record.result === 'D' ? 'Draw' : `${record.username} ${record.result === 'W' ? 'won' : 'lost'}`;
  const accuracy = review.done ? accuracyOf(review, (i) => review.moves[i].color === record.colour[0]) : null;
  return {
    players: `${white.username} (${white.rating}) vs ${black.username} (${black.rating})`,
    result: `${result} by ${endReasonLabel(record.endReason).toLowerCase()}`,
    accuracy: accuracy != null ? `${record.username}'s accuracy ${accuracy.toFixed(1)}%` : '',
  };
}
