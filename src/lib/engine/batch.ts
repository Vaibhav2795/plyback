// Analyses many games in parallel, one temporary worker per game in flight.
import type { EngineEval } from '@/types';
import { evaluate } from './evaluate';
import { StockfishClient } from './stockfish';

export interface BatchOptions {
  depth: number;
  signal?: AbortSignal;
  onStart?: (index: number) => void;
  onPosition?: () => void;
  onGame: (index: number, evals: EngineEval[]) => void;
}

/** Leaves one core for the page, and uses at most four. */
export const workerCount = () => Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));

/** `games` is a list of positions per game. Cancelling stops the workers straight away. */
export async function analyseMany(games: string[][], { depth, signal, onStart, onPosition, onGame }: BatchOptions): Promise<void> {
  if (!games.length || signal?.aborted) return;
  const engines = Array.from({ length: Math.min(workerCount(), games.length) }, () => new StockfishClient());
  // A terminated worker never answers, so cancelling must not wait for the current search.
  const cancelled = new Promise<void>((resolve) => signal?.addEventListener('abort', () => resolve(), { once: true }));
  let next = 0;
  const work = async (engine: StockfishClient) => {
    await engine.init();
    while (next < games.length && !signal?.aborted) {
      const index = next++;
      onStart?.(index);
      const evals: EngineEval[] = [];
      for (const fen of games[index]) {
        const result = await evaluate(engine, fen, depth);
        if (signal?.aborted) return;
        evals.push(result);
        onPosition?.();
      }
      onGame(index, evals);
    }
  };
  try {
    await Promise.race([Promise.all(engines.map(work)), cancelled]);
  } finally {
    engines.forEach((engine) => engine.dispose());
  }
}
