import type { ParsedPgn, Side } from './chess';
import type { GameRecord, Result } from './game';

export type Classification = 'book' | 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' | 'forced';
export type Phase = 'Opening' | 'Middlegame' | 'Endgame';

/** Engine result for a position, from White's point of view. */
export interface EngineEval {
  /** Centipawns; mates are mapped to large values. */
  cp: number;
  mate: number | null;
  best: string | null;
  pv: string[];
}

export interface ReviewedMove {
  classification: Classification;
  /** Winning chances given up, in percentage points. */
  loss: number;
  before: number;
  after: number;
  phase: Phase;
}

/** A parsed game together with what the engine has worked out so far. */
export interface Review extends ParsedPgn {
  record: GameRecord;
  bookPlies: number;
  evals: EngineEval[];
  rated: ReviewedMove[];
  done: boolean;
}

/** A fully analysed game, as used by the habits report. */
export interface AnalysedGame extends ParsedPgn {
  record: GameRecord;
  side: Side;
  result: Result;
  timeClass: string;
  opening: string;
  bookPlies: number;
  evals: EngineEval[];
}
