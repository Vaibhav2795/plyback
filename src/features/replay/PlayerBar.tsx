'use client';

import { cx } from '@/components/ui/cx';
import { accuracyOf } from '@/lib/analysis/turningPoints';
import { formatClock } from '@/lib/chess/clock';
import { materialBalance } from '@/lib/chess/material';
import type { Review, Side } from '@/types';
import { useReview } from './ReviewProvider';
import styles from './Layout.module.css';

/** The mover's clock after their last move before this ply, or the starting time. */
export function clockAt(review: Review, side: Side, ply: number): number | null {
  for (let i = ply - 1; i >= 0; i--) {
    const left = review.clocks[i];
    if (review.moves[i].color === side && left != null) return left;
  }
  return review.baseTime && review.clocks.length ? review.baseTime : null;
}

export function PlayerBar({ side }: { side: Side }) {
  const { review, view, board } = useReview();
  if (!review || !view) return <div className={styles.playerBar} />;
  const player = review.record.source[side === 'w' ? 'white' : 'black'];
  // Material counts the king as nothing, so the balance is the familiar "+3".
  const material = materialBalance(view.fen, side);
  const accuracy = review.done ? accuracyOf(review, (i) => review.moves[i].color === side) : null;
  const clock = clockAt(review, side, board.ply);
  const running = view.fen.split(' ')[1] === side && board.ply < review.moves.length;
  return (
    <div className={styles.playerBar}>
      <span className={styles.dot} style={{ background: side === 'w' ? '#fff' : '#222' }} />
      <span className={styles.name}>{player.username}</span>
      <span className={styles.rating}>{player.rating}</span>
      {material > 0 && <span className={styles.material}>+{material}</span>}
      {accuracy != null && (
        <span className={styles.pill} title="Accuracy">
          {accuracy.toFixed(1)}%
        </span>
      )}
      {clock != null && <span className={cx(styles.clock, running && styles.running)}>{formatClock(clock)}</span>}
    </div>
  );
}
