import type { PieceType, Side } from '@/types';

export const FILES = 'abcdefgh';

export interface BoardPiece {
  type: PieceType;
  color: Side;
}

/** The other side to move. */
export const otherSide = (side: Side): Side => (side === 'w' ? 'b' : 'w');

/** The same position with the given side to move (en passant cleared). */
export function withTurn(fen: string, side: Side): string {
  const parts = fen.split(' ');
  parts[1] = side;
  parts[3] = '-';
  return parts.join(' ');
}

/** Identifies a position regardless of move counters. */
export const positionKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

/** Square name to piece, read straight from the FEN. */
export function boardFromFen(fen: string): Map<string, BoardPiece> {
  const board = new Map<string, BoardPiece>();
  fen
    .split(' ')[0]
    .split('/')
    .forEach((row, rank) => {
      let file = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) file += Number(ch);
        else board.set(FILES[file++] + (8 - rank), { type: ch.toLowerCase() as PieceType, color: ch === ch.toUpperCase() ? 'w' : 'b' });
      }
    });
  return board;
}

/** The 64 squares in display order (top-left first) for the given orientation. */
export function squaresInView(flipped: boolean): string[] {
  return Array.from({ length: 64 }, (_, i) => {
    const row = Math.floor(i / 8);
    const column = i % 8;
    const rank = flipped ? row + 1 : 8 - row;
    return FILES[flipped ? 7 - column : column] + rank;
  });
}

/** Whether a square is dark. a1 is dark. */
export const isDarkSquare = (square: string) => (FILES.indexOf(square[0]) + Number(square[1])) % 2 === 1;
