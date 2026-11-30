// Types for the parts of chess.js 0.10.3 that Plyback uses (the package ships none).
declare module 'chess.js' {
  import type { PieceType, Side, VerboseMove } from '@/types/chess';

  export type MoveInput = string | { from: string; to: string; promotion?: string };

  export class Chess {
    constructor(fen?: string);
    move(move: MoveInput, options?: { sloppy?: boolean }): VerboseMove | null;
    moves(): string[];
    moves(options: { verbose: true; square?: string }): VerboseMove[];
    undo(): VerboseMove | null;
    fen(): string;
    turn(): Side;
    board(): ({ type: PieceType; color: Side } | null)[][];
    get(square: string): { type: PieceType; color: Side } | null;
    put(piece: { type: PieceType; color: Side }, square: string): boolean;
    remove(square: string): { type: PieceType; color: Side } | null;
    history(): string[];
    /** Loads a PGN; false when it cannot be read. */
    load_pgn(pgn: string, options?: { sloppy?: boolean; newline_char?: string }): boolean;
    in_check(): boolean;
    in_checkmate(): boolean;
    in_draw(): boolean;
    game_over(): boolean;
  }
}
