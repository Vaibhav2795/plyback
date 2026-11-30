import { Chess } from 'chess.js';
import type { PieceType, Side } from '@/types';
import { boardFromFen } from './fen';

/** Conventional piece values; the king is worth nothing when counting material. */
export const PIECE_VALUES: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
/** Values for exchange decisions, where the king can never be traded. */
export const TRADE_VALUES: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const PIECE_NAMES: Record<PieceType, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** Material balance from one side's point of view. */
export function materialBalance(fen: string, side: Side): number {
  let total = 0;
  for (const piece of boardFromFen(fen).values()) total += (piece.color === side ? 1 : -1) * PIECE_VALUES[piece.type];
  return total;
}

/** Non-pawn material on the board, used to tell an endgame from a middlegame. */
export function nonPawnMaterial(fen: string): number {
  let total = 0;
  new Chess(fen).board().forEach((row) =>
    row.forEach((piece) => {
      if (piece && piece.type !== 'p' && piece.type !== 'k') total += PIECE_VALUES[piece.type];
    }),
  );
  return total;
}
