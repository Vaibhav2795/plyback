// Engine results kept in the browser, under the keys earlier versions used.
import { CACHE_DEPTHS, DEFAULT_DEPTH, HABITS_DEPTH, STORAGE_KEYS } from './constants';
import { readStorage, removeStorage, writeStorage } from './storage';
import type { EngineEval } from '@/types';

type PackedEval = [number, number | null, string | null, string];

/** The key holding a game’s results at one depth. */
export const evalKey = (url: string, depth: number) => `${STORAGE_KEYS.evalPrefix}${url}:${depth}`;

/** The compact stored form: [cp, mate, best, first eight moves]. */
export const packEvals = (evals: EngineEval[]): PackedEval[] => evals.map((e) => [e.cp, e.mate, e.best, e.pv.slice(0, 8).join(' ')]);
/** Reverses packEvals. */
export const unpackEvals = (rows: PackedEval[]): EngineEval[] => rows.map(([cp, mate, best, pv]) => ({ cp, mate, best, pv: pv ? pv.split(' ') : [] }));

/** Saved results for a game at `minDepth` or deeper, or null. */
export function cachedEvals(url: string, positions: number, minDepth: number = HABITS_DEPTH): EngineEval[] | null {
  for (const depth of [...CACHE_DEPTHS].reverse()) {
    if (depth < minDepth) break;
    const rows = readStorage<PackedEval[]>(evalKey(url, depth));
    if (rows && rows.length === positions) return unpackEvals(rows);
  }
  return null;
}

/** Stores a finished analysis. */
export const saveEvals = (url: string, depth: number, evals: EngineEval[]) => writeStorage(evalKey(url, depth), packEvals(evals));

/**
 * Whether to show the "Reviewed" tag: opened as a review at any depth, including the shallower
 * default of earlier versions, or at the chosen depth. Habit scans alone (their own depth) don't count.
 */
export const isReviewed = (url: string, depth: number = DEFAULT_DEPTH) =>
  CACHE_DEPTHS.some((d) => d > HABITS_DEPTH && !!readStorage(evalKey(url, d))) || !!readStorage(evalKey(url, depth));

/** The deepest saved analysis of a game, or null. */
export function savedDepth(url: string): number | null {
  for (const depth of [...CACHE_DEPTHS].reverse()) if (readStorage(evalKey(url, depth))) return depth;
  return null;
}

/** Saves a deeper analysis in place of the shallower ones, so a game keeps one result. */
export function replaceEvals(url: string, depth: number, evals: EngineEval[]): boolean {
  if (!saveEvals(url, depth, evals)) return false;
  CACHE_DEPTHS.filter((d) => d < depth).forEach((d) => removeStorage(evalKey(url, d)));
  return true;
}
