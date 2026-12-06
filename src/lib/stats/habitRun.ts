// Preparing and running the batch analysis behind the habits report and comparisons.
import { bookPlies } from '@/lib/chess/book';
import { parsePgn, positionCount } from '@/lib/chess/pgn';
import { HABITS_DEPTH, STORAGE_KEYS } from '@/lib/constants';
import { analyseMany, workerCount } from '@/lib/engine/batch';
import { cachedEvals, saveEvals } from '@/lib/reviewCache';
import { readStorage } from '@/lib/storage';
import type { AnalysedGame, EngineEval, GameRecord, Side } from '@/types';

/** Standard games of at least six moves. */
export const eligibleGames = (games: GameRecord[]) => games.filter((g) => g.rules === 'chess' && (g.source.pgn.match(/\d+\.\s/g) ?? []).length >= 6);

export type PreparedGame = Omit<AnalysedGame, 'evals'> & { evals: EngineEval[] | null };

/** A parsed game with any saved results attached. */
export function prepareGame(record: GameRecord): PreparedGame {
  const parsed = parsePgn(record.source.pgn);
  return {
    ...parsed,
    record,
    side: record.colour[0] as Side,
    result: record.result,
    timeClass: record.timeClass,
    opening: record.opening,
    bookPlies: bookPlies(record.source),
    evals: cachedEvals(record.url, parsed.fens.length, HABITS_DEPTH),
  };
}

/** Positions still to analyse, for the time estimate. Counted without playing through the games. */
export const positionsToAnalyse = (games: GameRecord[]) =>
  games.reduce((sum, record) => {
    const positions = positionCount(record.source.pgn);
    return sum + (cachedEvals(record.url, positions, HABITS_DEPTH) ? 0 : positions);
  }, 0);

export interface RunProgress {
  positions: number;
  total: number;
  finished: number;
  reused: number;
  games: number;
}

export interface RunOptions {
  signal?: AbortSignal;
  /** The working list; entries gain results as the run proceeds. */
  onItems?: (items: PreparedGame[]) => void;
  onStart?: (item: PreparedGame) => void;
  onProgress?: (progress: RunProgress) => void;
}

/** The entries that have results. */
export const analysed = (items: PreparedGame[]) => items.filter((g): g is AnalysedGame => !!g.evals);

/** Fills in engine results, reusing saved ones. Returns the games that have results. */
export async function analyseRecords(records: GameRecord[], { signal, onItems, onStart, onProgress }: RunOptions): Promise<AnalysedGame[]> {
  const items = records.map(prepareGame);
  const todo = items.filter((g) => !g.evals);
  const progress: RunProgress = {
    positions: 0,
    total: todo.reduce((sum, g) => sum + g.fens.length, 0),
    finished: items.length - todo.length,
    reused: items.length - todo.length,
    games: items.length,
  };
  const report = () => onProgress?.({ ...progress });
  onItems?.(items);
  report();
  await analyseMany(
    todo.map((g) => g.fens),
    {
      depth: HABITS_DEPTH,
      signal,
      onStart: (i) => onStart?.(todo[i]),
      onPosition: () => {
        progress.positions++;
        report();
      },
      onGame: (i, evals) => {
        todo[i].evals = evals;
        saveEvals(todo[i].record.url, HABITS_DEPTH, evals);
        progress.finished++;
        report();
      },
    },
  );
  return analysed(items);
}

/** A rough time range, from this device's last run when there was one. */
export function estimateDuration(positions: number): string {
  if (!positions) return 'ready in a moment';
  const measured = readStorage<number>(STORAGE_KEYS.habitSpeed);
  const seconds = (positions * (measured || 130 / workerCount())) / 1000;
  const [low, high] = measured ? [seconds * 0.8, seconds * 1.4] : [seconds * 0.7, seconds * 2.5];
  if (high < 60) return 'under a minute';
  const from = Math.max(1, Math.round(low / 60));
  return `about ${from}–${Math.max(from + 1, Math.ceil(high / 60))} min`;
}
