// Turns a game plus engine results into the rated review shown on the replay screen.
import { bookPlies } from '@/lib/chess/book';
import { parsePgn } from '@/lib/chess/pgn';
import type { EngineEval, GameRecord, Review } from '@/types';
import { classifyMove } from './classify';

/** A parsed game with no engine results yet. */
export function createReview(record: GameRecord): Review {
  return { ...parsePgn(record.source.pgn), record, bookPlies: bookPlies(record.source), evals: [], rated: [], done: false };
}

/** A new review holding these results, with every move rated that can be. */
export function withEvals(review: Review, evals: EngineEval[], done = false): Review {
  const next = { ...review, evals, done };
  const ratable = Math.max(0, Math.min(evals.length - 1, review.moves.length));
  // Earlier ratings never change, so only the new ones are worked out.
  const known = review.rated.length <= ratable && review.rated.every((_, i) => review.evals[i] === evals[i]) ? review.rated : [];
  const rated = known.slice();
  for (let i = rated.length; i < ratable; i++) rated.push(classifyMove(next, i));
  return { ...next, rated };
}
