import { cx } from '@/components/ui/cx';
import { formatEval, winPercent } from '@/lib/analysis/winPercent';
import type { EngineEval } from '@/types';
import styles from './MobileReplay.module.css';

/**
 * The phone's evaluation bar: as wide as the board, White's share filling from the left. The score
 * sits inside it, at the end of the side that is ahead, so the bar keeps its full length.
 */
export function EvalStrip({ evaluation, pending = '0.0' }: { evaluation: Pick<EngineEval, 'cp' | 'mate'> | null | undefined; pending?: string }) {
  const white = evaluation ? winPercent(evaluation.cp) : 50;
  const label = formatEval(evaluation).replace(/^-/, '−') || pending;
  const whiteAhead = white >= 50;
  return (
    <div className={styles.evalRow} role="img" aria-label={evaluation ? `Evaluation ${label}` : 'Evaluating'}>
      <i className={styles.evalFill} style={{ width: `${white}%` }} />
      <span className={cx(styles.evalNumber, whiteAhead ? styles.evalOnWhite : styles.evalOnBlack)}>{label}</span>
    </div>
  );
}
