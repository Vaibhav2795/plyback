// What the board shows, derived from the review and board state.
import type { LiveAnalysis } from './useLiveLines';
import type { BoardState } from './useBoardState';
import type { BoardView, LineVerdict } from './types';
import type { Classification, EngineEval, Review } from '@/types';

export interface Arrow {
  uci: string;
  colour: string;
  opacity: number;
}
export const BEST_COLOUR = '#15a34a';
export const LIVE_COLOUR = '#1d8fd1';

export const hidesEngine = (board: BoardState) => !!board.challenge && !board.challenge.solved && !board.challenge.revealed;

/** The position on the board and the move that led to it. */
export function boardView(review: Review, board: BoardState): BoardView & { offGame: boolean } {
  const { variation, challenge, ply } = board;
  if (variation) {
    const step = variation.steps[variation.index - 1];
    return { fen: step ? step.fen : review.fens[variation.base], last: step ? step.move : review.moves[variation.base - 1], offGame: true };
  }
  if (challenge?.shown) return { ...challenge.shown, offGame: true };
  return { fen: review.fens[ply], last: review.moves[ply - 1], offGame: false };
}

function challengeArrows(review: Review, board: BoardState): Arrow[] | null {
  const { challenge } = board;
  if (!challenge) return null;
  const best = review.evals[challenge.index]?.best;
  const show = ((challenge.solved || challenge.revealed) && !challenge.shown) || challenge.hint === 2;
  return show && best ? [{ uci: best, colour: BEST_COLOUR, opacity: 0.85 }] : [];
}

/** `showBest` false hides the better-move arrow (the phone layout shows it on request). */
export function boardArrows(review: Review, board: BoardState, fen: string, live: LiveAnalysis, showBest = true): Arrow[] {
  const arrows = challengeArrows(review, board) ?? [];
  const rating = review.rated[board.ply - 1];
  const best = review.evals[board.ply - 1]?.best;
  if (showBest && !board.challenge && !board.variation && rating && !['best', 'forced', 'excellent'].includes(rating.classification) && best)
    arrows.push({ uci: best, colour: BEST_COLOUR, opacity: 0.85 });
  if (board.panel === 'analysis' && !hidesEngine(board) && live.fen === fen && live.done && live.lines[0])
    arrows.push({ uci: live.lines[0].pv[0], colour: LIVE_COLOUR, opacity: 0.7 });
  return arrows;
}

export function evalForBar(review: Review, board: BoardState, verdict: LineVerdict | undefined): EngineEval | null {
  if (board.variation) return verdict?.state === 'rated' ? verdict.after : null;
  return review.evals[board.ply] ?? null;
}

/** The rating shown as a badge on the destination square; none away from the game. */
export function squareRating(review: Review, board: BoardState, offGame: boolean): Classification | null {
  return offGame ? null : (review.rated[board.ply - 1]?.classification ?? null);
}
