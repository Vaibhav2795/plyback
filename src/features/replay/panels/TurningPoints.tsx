'use client';

import { Button } from '@/components/ui/Button';
import { ClassBadge } from '@/components/ui/Labels';
import text from '@/components/ui/text.module.css';
import { turningPoints } from '@/lib/analysis/turningPoints';
import { moveNumber } from '@/lib/chess/moves';
import type { Review } from '@/types';
import { useReview } from '../ReviewProvider';
import styles from './Summary.module.css';

/** `onJumped` runs after jumping to a move (the phone's Summary sheet closes itself). */
function List({ review, onJumped }: { review: Review; onJumped?: () => void }) {
  const { jump } = useReview();
  const points = turningPoints(review.rated);
  if (!points.length)
    return <p className={text.small}>{review.done ? 'No big mistakes in this game. Clean!' : 'Turning points appear as the engine finds them.'}</p>;
  return points.map(({ index, move }) => {
    const played = review.moves[index];
    return (
      <button
        key={index}
        type="button"
        onClick={() => {
          jump(index + 1);
          onJumped?.();
        }}
      >
        <ClassBadge kind={move.classification} />
        <b>
          {moveNumber(index)} {played.san}
        </b>
        <span className={text.mute}>{review.record.source[played.color === 'w' ? 'white' : 'black'].username}</span>
        <span className={styles.swing}>
          {Math.round(move.before)}% → {Math.round(move.after)}%
        </span>
      </button>
    );
  });
}

export function TurningPoints({ review, onJumped }: { review: Review; onJumped?: () => void }) {
  const { jumpTurningPoint } = useReview();
  return (
    <div>
      <div className={styles.turningHeader}>
        <p className={styles.section}>Turning points</p>
        <div className={styles.navigation}>
          <Button size="mini" onClick={() => jumpTurningPoint(-1)}>
            ‹ Prev
          </Button>
          <Button size="mini" onClick={() => jumpTurningPoint(1)}>
            Next ›
          </Button>
        </div>
      </div>
      <div className={styles.moments}>
        <List review={review} onJumped={onJumped} />
      </div>
    </div>
  );
}
