export type Side = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

/** A move as chess.js reports it. */
export interface VerboseMove {
  color: Side;
  from: string;
  to: string;
  piece: PieceType;
  captured?: PieceType;
  promotion?: PieceType;
  flags: string;
  san: string;
}

export interface ParsedPgn {
  head: Record<string, string>;
  /** Position before each move, plus the final position. */
  fens: string[];
  moves: VerboseMove[];
  /** Seconds left on the mover's clock after each move, where recorded. */
  clocks: (number | undefined)[];
  baseTime: number | null;
  increment: number;
  /** 'chess960' for Chess960 / Freestyle games (read with chessops); absent for standard chess. */
  variant?: 'chess960';
  /** The first move that couldn't be read: its index (0 is White's first move) and text. */
  error?: { ply: number; san: string };
}
