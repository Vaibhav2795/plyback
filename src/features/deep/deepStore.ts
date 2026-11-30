'use client';

// "Re-analyse deeper": one background run at a time, in the shared engine queue. It never touches
// the replay's own state while running; the finished result replaces the saved analysis.
import { useSyncExternalStore } from 'react';
import { sharedEngine } from '@/hooks/useEngine';
import { notifyStorageChanged } from '@/hooks/useStoredState';
import { createReview } from '@/lib/analysis/review';
import { track } from '@/lib/analytics';
import { evaluate } from '@/lib/engine/evaluate';
import { recordSpeed } from '@/lib/engine/speed';
import { isAbort } from '@/lib/engine/stockfish';
import { replaceEvals } from '@/lib/reviewCache';
import type { EngineEval, GameRecord } from '@/types';

export interface DeepJob {
  url: string;
  title: string;
  depth: number;
  done: number;
  total: number;
  state: 'running' | 'done' | 'cancelled' | 'failed';
  message: string;
}

export interface DeepResult {
  url: string;
  depth: number;
  evals: EngineEval[];
  /** Increases with each finished run. */
  seq: number;
}

let job: DeepJob | null = null;
let result: DeepResult | null = null;
let controller: AbortController | null = null;
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const set = (patch: Partial<DeepJob>) => {
  if (job) job = { ...job, ...patch };
  emit();
};

async function run(record: GameRecord, depth: number, signal: AbortSignal) {
  const { fens } = createReview(record);
  const engine = sharedEngine();
  const evals: EngineEval[] = [];
  const started = performance.now();
  try {
    await engine.init();
    for (const fen of fens) {
      evals.push(await evaluate(engine, fen, depth, signal));
      if (signal.aborted) return;
      set({ done: evals.length });
    }
    recordSpeed(depth, fens.length, performance.now() - started);
    // Only now is the saved review replaced; a cancelled run leaves it as it was.
    if (!replaceEvals(record.url, depth, evals)) {
      set({ state: 'failed', message: "Storage is full, so the deeper analysis wasn't saved." });
      return;
    }
    result = { url: record.url, depth, evals, seq: ++seq };
    notifyStorageChanged();
    track('review-reanalysed');
    set({ state: 'done' });
  } catch (error) {
    if (signal.aborted || isAbort(error)) return;
    set({ state: 'failed', message: error instanceof Error ? error.message : 'The engine stopped.' });
  }
}

/** Starts a deeper analysis, stopping any other one first. */
export function startDeep(record: GameRecord, depth: number) {
  controller?.abort();
  controller = new AbortController();
  const { white, black } = record.source;
  job = {
    url: record.url,
    title: `${white.username} vs ${black.username}`,
    depth,
    done: 0,
    total: createReview(record).fens.length,
    state: 'running',
    message: '',
  };
  emit();
  run(record, depth, controller.signal);
}

/** Stops the run; the saved review stays unchanged. */
export function cancelDeep() {
  controller?.abort();
  controller = null;
  if (job?.state === 'running') set({ state: 'cancelled' });
}

/** Clears a finished, failed or cancelled run from view. */
export function dismissDeep() {
  if (job && job.state !== 'running') {
    job = null;
    emit();
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useDeepJob = () =>
  useSyncExternalStore(
    subscribe,
    () => job,
    () => null,
  );

export const useDeepResult = () =>
  useSyncExternalStore(
    subscribe,
    () => result,
    () => null,
  );
