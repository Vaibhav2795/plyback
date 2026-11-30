import type { Classification, EngineEval, VerboseMove } from '@/types';

/** A position shown instead of the game's own, and the move that led to it. */
export interface BoardView {
  fen: string;
  last: VerboseMove | undefined;
}

export interface Challenge {
  /** The move being reconsidered. */
  index: number;
  solved: boolean;
  revealed: boolean;
  message: string;
  tone: '' | 'ok' | 'no';
  hint: number;
  shown: BoardView | null;
  busy: boolean;
}

export interface LineStep {
  move: VerboseMove;
  before: string;
  fen: string;
}

/** A "what if" line branching from a game position. */
export interface Variation {
  base: number;
  steps: LineStep[];
  /** How many steps are on the board. */
  index: number;
}

export type LineVerdict =
  | { state: 'loading' }
  | { state: 'failed'; error: string }
  | { state: 'rated'; classification: Classification; loss: number; before: EngineEval; after: EngineEval };
