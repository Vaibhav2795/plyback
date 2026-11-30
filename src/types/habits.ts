import type { SourceGame } from './game';
import type { Phase } from './analysis';

export interface HabitInstance {
  game: number;
  ply: number;
  loss: number;
  note?: string;
}

export interface Habit<Example = HabitInstance> {
  id: string;
  title: string;
  tip: string;
  /** Average winning chances lost per instance; null when the habit is not about that. */
  cost: number | null;
  extra: string;
  count: number;
  games: number;
  impact: number;
  examples: Example[];
}

export interface PhaseSummary {
  name: Phase;
  accuracy: number | null;
  errorRate: number;
  moves: number;
}

export interface HabitsReport<Example = HabitInstance> {
  games: number;
  accuracy: number | null;
  winning: number;
  winningWon: number;
  phases: PhaseSummary[];
  habits: Habit<Example>[];
}

/** One example position inside a saved report. Stored format: do not rename. */
export interface StoredExample {
  url: string;
  ply: number;
  note: string;
  fen: string;
  san: string;
  opp: string;
  flip: boolean;
}

export interface StoredReport extends HabitsReport<StoredExample> {
  gamesById: Record<string, { g: SourceGame; user: string }>;
  from: number;
  to: number;
  at: number;
  partialOf?: number;
}
