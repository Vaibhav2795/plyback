'use client';

import { formatEval, winPercent } from '@/lib/analysis/winPercent';
import { useReview } from './ReviewProvider';
import styles from './Layout.module.css';

export function EvalBar() {
  const { evaluation, board } = useReview();
  const whiteShare = evaluation ? winPercent(evaluation.cp) : 50;
  const whiteAhead = !evaluation || evaluation.cp >= 0;
  // The number sits at the end of the bar belonging to whoever is ahead.
  const textAtBottom = whiteAhead !== board.flipped;
  return (
    <div className={styles.evalBar}>
      <div className={styles.evalFill} style={{ height: `${whiteShare}%`, top: board.flipped ? 0 : 'auto', bottom: board.flipped ? 'auto' : 0 }} />
      <span className={styles.evalText} style={{ color: whiteAhead ? '#333' : '#eee', top: textAtBottom ? 'auto' : 4, bottom: textAtBottom ? 4 : 'auto' }}>
        {formatEval(evaluation).replace('+', '')}
      </span>
    </div>
  );
}
