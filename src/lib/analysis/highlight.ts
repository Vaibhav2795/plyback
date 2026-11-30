import { toUci } from '@/lib/chess/moves';
import type { Review, Side } from '@/types';
import { detectTactics, type Tactic } from './tactics';

/** The most share-worthy move one side played: a named tactic or mate first, then a big swing. */
export function highlightMove(review: Pick<Review, 'moves' | 'rated' | 'fens'>, side: Side) {
  let best: { index: number; san: string; tactic?: Tactic; points: number } | null = null;
  review.moves.forEach((move, index) => {
    const rating = review.rated[index];
    if (!rating || move.color !== side || rating.classification !== 'best') return;
    const tactic: Tactic | undefined = detectTactics(review.fens[index], toUci(move))[0];
    let points = 1;
    if (tactic) points += 40;
    if (move.san.includes('#')) points += 60;
    if (move.captured) points += 4;
    if (move.san.includes('+')) points += 6;
    if (move.promotion) points += 15;
    // Punishing a blunder is more memorable than a routine move.
    if (index > 0 && review.rated[index - 1]) points += Math.min(30, review.rated[index - 1].loss);
    if (rating.before > 97) points -= 20;
    if (!best || points > best.points) best = { index, san: move.san, tactic, points };
  });
  return best as { index: number; san: string; tactic?: Tactic; points: number } | null;
}
