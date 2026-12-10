// The phone layout's coaching card in a few words: the verdict, one sentence of why, and the
// better move. Uses the same explanations as the desktop Insights panel, cut down.
import { accuracyOf } from '@/lib/analysis/turningPoints';
import { reasons, whatWentWrong } from '@/lib/analysis/explain';
import { formatEval } from '@/lib/analysis/winPercent';
import { fromUci, moveNumber, playUci, toUci } from '@/lib/chess/moves';
import { chessJsAt } from '@/lib/chess/variant';
import { CLASSIFICATIONS, ERROR_CLASSES } from '@/lib/constants';
import { endReasonLabel } from '@/lib/stats/records';
import type { Classification, Review, VerboseMove } from '@/types';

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
  /** The engine's best move in the position after this one, with how it goes on: "36…Rc8 37.Nf5 g6". */
  next: string | null;
}

const mateFor = (mate: number | null, sign: number) => (mate != null && mate * sign > 0 ? mate * sign : null);
const minus = (text: string) => text.replace(/^-/, '−');

/** One move of an engine line, played out: its numbered label and the position after it. */
export interface LineStep {
  /** "36…Rc8", or just "g6" mid-pair. */
  label: string;
  fen: string;
  move: VerboseMove;
}

/** An engine line from the position at `ply`, move by move, up to `limit` moves. */
export function lineSteps(fen: string, ply: number, line: string[] | undefined, limit = 3): LineStep[] {
  const steps: LineStep[] = [];
  if (!line?.length) return steps;
  try {
    const chess = chessJsAt(fen);
    for (const [k, uci] of line.slice(0, limit).entries()) {
      const move = chess.move(fromUci(uci));
      if (!move) break;
      const index = ply + k;
      steps.push({ label: k === 0 || index % 2 === 0 ? `${moveNumber(index)}${move.san}` : move.san, fen: chess.fen(), move });
    }
  } catch {
    // A line that doesn't fit the position: as far as it went.
  }
  return steps;
}

/** An engine line from the position at `ply`, numbered: "36…Rc8 37.Nf5 g6". */
export function numberedLine(fen: string, ply: number, line: string[] | undefined, limit = 3): string | null {
  const steps = lineSteps(fen, ply, line, limit);
  return steps.length ? steps.map((step) => step.label).join(' ') : null;
}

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
          lastMove: review.moves[index - 1],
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
    next: numberedLine(review.fens[ply], ply, review.evals[ply]?.pv),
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
