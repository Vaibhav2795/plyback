'use client';

import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import text from '@/components/ui/text.module.css';
import { DeepControls } from '@/features/deep/DeepControls';
import { openReviewShare } from '@/features/share/shareStore';
import { DEPTH_OPTIONS } from '@/lib/constants';
import type { Review } from '@/types';
import { useReview } from '../ReviewProvider';
import { RotatingTip } from '../Tip';
import { AccuracySummary } from './AccuracySummary';
import { TurningPoints } from './TurningPoints';
import styles from './Summary.module.css';

function Options({ review }: { review: Review }) {
  const { depth, setDepth, reanalyse } = useReview();
  return (
    <>
      {review.done && <DeepControls record={review.record} positions={review.fens.length} />}
      <div className={styles.options}>
        Engine depth{' '}
        <Select value={depth} onChange={(event) => setDepth(Number(event.target.value))} aria-label="Engine depth">
          {DEPTH_OPTIONS.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </Select>
        <Button size="small" onClick={reanalyse}>
          Re-analyse
        </Button>
      </div>
    </>
  );
}

/** While analysing: the progress row. Once complete: "Start review →", kept in view as the panel scrolls. */
function PrimaryAction({ review }: { review: Review }) {
  const { analysis, forward, setPanel, board } = useReview();
  if (!review.done)
    return (
      <div className={styles.progress} aria-live="polite">
        <span>{analysis.status}</span>
        {!analysis.failed && (
          <span className={styles.track}>
            <i style={{ width: `${analysis.percent}%` }} />
          </span>
        )}
      </div>
    );
  return (
    <div className={styles.primary}>
      <Button
        variant="primary"
        onClick={() => {
          if (!board.ply) forward();
          setPanel('analysis');
        }}
      >
        {board.ply ? 'Continue review →' : 'Start review →'}
      </Button>
    </div>
  );
}

export function SummaryPanel({ review }: { review: Review }) {
  const { analysis, board, practice, setPractice, leaveChallenge } = useReview();
  return (
    <>
      <PrimaryAction review={review} />
      {!review.done && !analysis.failed && <RotatingTip every={7000} fade />}
      <AccuracySummary review={review} />
      <Button onClick={() => openReviewShare(review)}>Share this review</Button>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={practice}
          onChange={(event) => {
            setPractice(event.target.checked);
            if (!event.target.checked && board.challenge) leaveChallenge(false);
          }}
        />{' '}
        Pause at mistakes so I can find a better move
      </label>
      <p className={`${text.small} ${styles.tip}`}>Tip: move any piece on the board to try your own idea.</p>
      <TurningPoints review={review} />
      <Options review={review} />
      {review.done && <div className={styles.primarySpacer} aria-hidden="true" />}
    </>
  );
}
