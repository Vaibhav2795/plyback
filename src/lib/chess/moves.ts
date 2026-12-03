import { Chess } from 'chess.js';
import type { VerboseMove } from '@/types';
import { Chess960Game, needsChess960 } from './variant';

/** A chess.js move in UCI notation, for example "e7e8q". */
export const toUci = (move: Pick<VerboseMove, 'from' | 'to' | 'promotion'>) => move.from + move.to + (move.promotion ?? '');

/** UCI notation as chess.js move input; promotions default to a queen. */
export const fromUci = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });

/** Plays a UCI move on a position and returns the move, or null when illegal. */
export function playUci(fen: string, uci: string | null | undefined): VerboseMove | null {
  if (!uci) return null;
  if (needsChess960(fen)) return Chess960Game.from(fen)?.playUci(uci) ?? null;
  return new Chess(fen).move(fromUci(uci));
}

/** The position after a UCI move, or null when illegal. */
export function fenAfter(fen: string, uci: string): string | null {
  if (needsChess960(fen)) {
    const game = Chess960Game.from(fen);
    return game?.playUci(uci) ? game.fen() : null;
  }
  const chess = new Chess(fen);
  return chess.move(fromUci(uci)) ? chess.fen() : null;
}

/** Up to `limit` moves of an engine line in algebraic notation. */
export function lineToSan(fen: string, line: string[], limit: number): string {
  const sans: string[] = [];
  if (needsChess960(fen)) {
    const game = Chess960Game.from(fen);
    for (const uci of game ? line.slice(0, limit) : []) {
      const move = game!.playUci(uci);
      if (!move) break;
      sans.push(move.san);
    }
    return sans.join(' ');
  }
  const chess = new Chess(fen);
  for (const uci of line.slice(0, limit)) {
    const move = chess.move(fromUci(uci));
    if (!move) break;
    sans.push(move.san);
  }
  return sans.join(' ');
}

/** "12." for White's move at ply index 22, "12…" for Black's. */
export const moveNumber = (plyIndex: number) => `${Math.floor(plyIndex / 2) + 1}${plyIndex % 2 ? '…' : '.'}`;
