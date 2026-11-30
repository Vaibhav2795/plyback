'use client';

// Runs the engine over an opened game. Each run has its own AbortController, so a
// stale analysis can never write into a newer review.
import { useCallback, useEffect, useState } from 'react';
import { sharedEngine } from '@/hooks/useEngine';
import { createReview, withEvals } from '@/lib/analysis/review';
import { track } from '@/lib/analytics';
import { evaluate } from '@/lib/engine/evaluate';
import { isAbort } from '@/lib/engine/stockfish';
import { percent as percentOf } from '@/lib/format';
import { DEEP_DEPTHS } from '@/lib/constants';
import { recordSpeed } from '@/lib/engine/speed';
import { useDeepResult } from '@/features/deep/deepStore';
import { cachedEvals, saveEvals, savedDepth } from '@/lib/reviewCache';
import { saveGame } from '@/lib/savedGames';
import { notifyStorageChanged } from '@/hooks/useStoredState';
import type { OpenGame } from '@/state/GameSession';
import type { EngineEval, Review } from '@/types';

export interface AnalysisState {
  /** The open game this belongs to, and how many times it has been re-run. */
  id: number;
  run: number;
  depth: number;
  review: Review | null;
  status: string;
  percent: number;
  failed: boolean;
  /** The deeper re-analysis already applied (see deepStore). */
  deepSeq: number;
}

const EMPTY: AnalysisState = { id: 0, run: 0, depth: 0, review: null, status: '', percent: 0, failed: false, deepSeq: 0 };

/** The starting point for a game: finished already when saved results exist. */
function initialState(open: OpenGame | null, run: number, depth: number): AnalysisState {
  if (!open) return EMPTY;
  const review = createReview(open.record);
  const cached = run === 0 ? cachedEvals(open.record.url, review.fens.length, open.minDepth ?? depth) : null;
  const base = { id: open.id, run, depth, failed: false, deepSeq: 0 };
  if (cached) {
    const deep = savedDepth(open.record.url);
    const status = deep && deep >= DEEP_DEPTHS[0] ? `Saved analysis loaded · depth ${deep}` : 'Saved analysis loaded';
    return { ...base, review: withEvals(review, cached, true), status, percent: 100 };
  }
  return { ...base, review, status: 'Loading engine…', percent: 0 };
}

const progressText = (index: number, moves: number) => `Analysing move ${Math.max(1, Math.ceil(index / 2))} of ${Math.ceil(moves / 2)}`;

async function analyse(start: AnalysisState, signal: AbortSignal, update: (patch: Partial<AnalysisState>) => void) {
  let review = start.review as Review;
  const engine = sharedEngine();
  const evals: EngineEval[] = [];
  try {
    await engine.init();
    const started = performance.now();
    for (let i = 0; i < review.fens.length; i++) {
      const result = await evaluate(engine, review.fens[i], start.depth, signal);
      if (signal.aborted) return;
      evals.push(result);
      review = withEvals(review, evals.slice());
      update({ review, status: progressText(i, review.moves.length), percent: percentOf(i + 1, review.fens.length) });
    }
    recordSpeed(start.depth, evals.length, performance.now() - started);
    saveEvals(review.record.url, start.depth, evals);
    notifyStorageChanged();
    update({ review: { ...review, done: true }, status: 'Analysis complete', percent: 100 });
  } catch (error) {
    if (!signal.aborted && !isAbort(error)) update({ status: error instanceof Error ? error.message : 'The engine failed to load.', failed: true });
  }
}

export function useAnalysis(open: OpenGame | null, depth: number) {
  const [state, setState] = useState<AnalysisState>(EMPTY);
  const deep = useDeepResult();
  // A different game resets during render, so nothing ever shows the previous one.
  if (state.id !== (open?.id ?? 0)) setState(initialState(open, 0, depth));
  // A deeper re-analysis of this game finished: show it. A new run number stops any ongoing analysis.
  else if (open && state.review && deep && deep.url === open.record.url && deep.seq !== state.deepSeq && deep.evals.length === state.review.fens.length)
    setState((old) =>
      old.review
        ? {
            ...old,
            run: old.run + 1,
            depth: deep.depth,
            deepSeq: deep.seq,
            review: withEvals({ ...old.review, evals: [], rated: [] }, deep.evals, true),
            status: `Re-analysed at depth ${deep.depth}`,
            percent: 100,
            failed: false,
          }
        : old,
    );

  const rerun = useCallback(() => setState((old) => (open ? initialState(open, old.run + 1, depth) : old)), [open, depth]);

  useEffect(() => {
    if (!open) return;
    track('game-replayed');
    saveGame(open.record);
    notifyStorageChanged();
  }, [open?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- once per opening of a game

  const needsRun = !!state.review && !state.review.done;
  useEffect(() => {
    if (!needsRun) return;
    const controller = new AbortController();
    const { id, run } = state;
    const update = (patch: Partial<AnalysisState>) =>
      setState((old) => (old.id === id && old.run === run && !controller.signal.aborted ? { ...old, ...patch } : old));
    analyse(state, controller.signal, update);
    return () => controller.abort();
  }, [state.id, state.run]); // eslint-disable-line react-hooks/exhaustive-deps -- one run per game and re-run

  return { ...state, rerun };
}
