import { TURNING_POINT_LOSS } from '@/lib/constants';
import type { Review, ReviewedMove, Side } from '@/types';
import { meanAccuracy, moveAccuracy } from './accuracy';

/** Moves that swung the game: mistakes, blunders and the larger inaccuracies. */
export function turningPoints(rated: ReviewedMove[]) {
  return rated.flatMap((move, index) => {
    if (!move) return [];
    const notable =
      move.classification === 'mistake' || move.classification === 'blunder' || (move.classification === 'inaccuracy' && move.loss >= TURNING_POINT_LOSS);
    return notable ? [{ index, move }] : [];
  });
}

/** Accuracy over the moves that pass the test. */
export function accuracyOf(review: Pick<Review, 'rated' | 'moves'>, test: (index: number) => boolean): number | null {
  return meanAccuracy(review.moves.map((_, i) => (review.rated[i] && test(i) ? moveAccuracy(review.rated[i]) : null)));
}

/** The numbers behind the one-paragraph summary of a player's game. */
export function coachSummary(review: Pick<Review, 'rated' | 'moves'>, side: Side) {
  const mine = review.rated.flatMap((move, index) => (move && review.moves[index].color === side ? [{ move, index }] : []));
  const worst = [...mine].sort((a, b) => b.move.loss - a.move.loss)[0];
  return {
    accuracy: accuracyOf(review, (i) => review.moves[i].color === side),
    errors: mine.filter(({ move }) => move.classification === 'mistake' || move.classification === 'blunder').length,
    biggest: worst && worst.move.loss >= 10 ? worst : null,
  };
}
