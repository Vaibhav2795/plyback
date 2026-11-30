import type { OpenGame } from '@/state/GameSession';
import type { Review } from '@/types';
import type { LineStep } from './types';
import type { BoardState } from './useBoardState';

export interface Inputs {
  open: OpenGame | null;
  review: Review | null;
  user: string;
  practice: boolean;
  depth: number;
  judge: (review: Review, step: LineStep, depth: number) => void;
}

/** Lets event handlers read the newest values and change the board state. */
export interface BoardAccess {
  now: () => Inputs & { board: BoardState };
  patch: (change: (old: BoardState) => Partial<BoardState>) => void;
}
