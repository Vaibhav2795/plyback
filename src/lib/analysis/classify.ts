import { chessJsAt } from '@/lib/chess/variant';
import { LOSS_THRESHOLDS } from '@/lib/constants';
import { nonPawnMaterial } from '@/lib/chess/material';
import { toUci } from '@/lib/chess/moves';
import type { Classification, EngineEval, ParsedPgn, Phase, ReviewedMove } from '@/types';
import { winPercent } from './winPercent';

/** Opening for the first 8 moves, then middlegame until little material is left. */
export function gamePhase(fens: string[], i: number): Phase {
  if (i < 16) return 'Opening';
  return nonPawnMaterial(fens[i]) <= 26 ? 'Endgame' : 'Middlegame';
}

/** Rating for a move that was not the engine's choice, from the winning chances lost. */
export function rateLoss(loss: number): Classification {
  if (loss < LOSS_THRESHOLDS.excellent) return 'excellent';
  if (loss < LOSS_THRESHOLDS.good) return 'good';
  if (loss < LOSS_THRESHOLDS.inaccuracy) return 'inaccuracy';
  return loss < LOSS_THRESHOLDS.mistake ? 'mistake' : 'blunder';
}

export interface ClassifiableGame extends Pick<ParsedPgn, 'fens' | 'moves'> {
  evals: EngineEval[];
  bookPlies: number;
}

/** Rates move i. Needs the evaluations before and after it. */
export function classifyMove(game: ClassifiableGame, i: number): ReviewedMove {
  const move = game.moves[i];
  const sign = move.color === 'w' ? 1 : -1;
  const before = winPercent(sign * game.evals[i].cp);
  const after = winPercent(sign * game.evals[i + 1].cp);
  const loss = Math.max(0, before - after);
  let classification: Classification;
  if (chessJsAt(game.fens[i]).moves().length === 1) classification = 'forced';
  else if (i < game.bookPlies && loss < LOSS_THRESHOLDS.mistake) classification = 'book';
  else if (toUci(move) === game.evals[i].best) classification = 'best';
  else classification = rateLoss(loss);
  return { classification, loss, before, after, phase: gamePhase(game.fens, i) };
}

/** The evaluation of a finished position, or null when the engine is needed. */
export function terminalEval(fen: string): EngineEval | null {
  const chess = chessJsAt(fen);
  if (chess.in_checkmate()) return { cp: chess.turn() === 'w' ? -10000 : 10000, mate: 0, best: null, pv: [] };
  if (chess.in_draw()) return { cp: 0, mate: null, best: null, pv: [] };
  return null;
}
