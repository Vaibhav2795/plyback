import { chessJsAt } from '@/lib/chess/variant';
import { otherSide, withTurn } from '@/lib/chess/fen';
import { TRADE_VALUES } from '@/lib/chess/material';
import type { PieceType, Side, VerboseMove } from '@/types';

/** Every capture the given side could make if it were its turn. */
export function capturesBy(fen: string, side: Side): VerboseMove[] {
  try {
    return chessJsAt(withTurn(fen, side))
      .moves({ verbose: true })
      .filter((m) => m.captured);
  } catch {
    return [];
  }
}

/** Whether the piece on a square is protected by its own side. */
export function isDefended(fen: string, square: string, side: Side): boolean {
  const chess = chessJsAt(withTurn(fen, side));
  const piece = chess.get(square);
  if (!piece || piece.type === 'k') return false;
  // Pretend the piece is an enemy one and see whether anything can take it.
  chess.remove(square);
  chess.put({ type: piece.type, color: otherSide(side) }, square);
  return chess.moves({ verbose: true }).some((m) => m.to === square);
}

/** Captures worth making, per target square, with the cheapest attacker first. */
function winnableCaptures(fen: string, attacker: Side) {
  const bySquare = new Map<string, VerboseMove[]>();
  for (const move of capturesBy(fen, attacker)) {
    if (move.captured === 'k' || move.flags.includes('e')) continue;
    bySquare.set(move.to, [...(bySquare.get(move.to) ?? []), move]);
  }
  const defender = otherSide(attacker);
  return [...bySquare].flatMap(([square, moves]) => {
    const cheapest = [...moves].sort((a, b) => TRADE_VALUES[a.piece] - TRADE_VALUES[b.piece])[0];
    const target = cheapest.captured as PieceType;
    const winnable = !isDefended(fen, square, defender) || TRADE_VALUES[cheapest.piece] < TRADE_VALUES[target];
    return winnable ? [{ square, type: target, by: cheapest }] : [];
  });
}

/** Pieces of the given side that can be won right now. */
export const hangingPieces = (fen: string, side: Side) => winnableCaptures(fen, otherSide(side));

/** Enemy pieces the given side is threatening to win. */
export const threatsBy = (fen: string, side: Side) =>
  winnableCaptures(fen, side).map(({ square, type, by }) => ({ square, type, from: by.from, piece: by.piece }));
