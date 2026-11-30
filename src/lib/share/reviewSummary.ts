// The numbers a shared review shows: each side's accuracy and how many errors they made.
import { accuracyOf } from '@/lib/analysis/turningPoints';
import type { Review } from '@/types';

export interface SideSummary {
  accuracy: number | null;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
}

export interface ReviewSummary {
  white: SideSummary;
  black: SideSummary;
}

function side(review: Review, colour: 'w' | 'b'): SideSummary {
  const mine = (i: number) => review.moves[i].color === colour;
  const count = (kind: string) => review.rated.filter((m, i) => mine(i) && m.classification === kind).length;
  return { accuracy: accuracyOf(review, mine), blunders: count('blunder'), mistakes: count('mistake'), inaccuracies: count('inaccuracy') };
}

export const summariseReview = (review: Review): ReviewSummary => ({ white: side(review, 'w'), black: side(review, 'b') });

/** Adds wa/ba (accuracies) and w/b ("blunders,mistakes,inaccuracies") to a query. */
export function writeSummary(query: URLSearchParams, summary: ReviewSummary) {
  const { white, black } = summary;
  if (white.accuracy != null) query.set('wa', white.accuracy.toFixed(1));
  if (black.accuracy != null) query.set('ba', black.accuracy.toFixed(1));
  query.set('w', [white.blunders, white.mistakes, white.inaccuracies].join(','));
  query.set('b', [black.blunders, black.mistakes, black.inaccuracies].join(','));
}

type Query = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

function accuracy(value: string | undefined) {
  const n = Number(value);
  return value && Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

function counts(value: string | undefined) {
  const parts = (value ?? '').split(',').map(Number);
  return parts.length === 3 && parts.every((n) => Number.isInteger(n) && n >= 0 && n < 1000) ? parts : null;
}

/** Reads the summary back from a query, keeping only well-formed values. Display only. */
export function readSummary(query: Query): { white: Partial<SideSummary>; black: Partial<SideSummary> } {
  const sideOf = (acc: string, list: string): Partial<SideSummary> => {
    const c = counts(one(query[list]));
    return { accuracy: accuracy(one(query[acc])), ...(c ? { blunders: c[0], mistakes: c[1], inaccuracies: c[2] } : {}) };
  };
  return { white: sideOf('wa', 'w'), black: sideOf('ba', 'b') };
}
