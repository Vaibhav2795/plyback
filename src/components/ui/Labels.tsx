import { CLASSIFICATIONS } from '@/lib/constants';
import { RESULT_LABELS } from '@/lib/stats/records';
import type { Classification, Result } from '@/types';
import { cx } from './cx';
import styles from './Labels.module.css';

/** "Won", "Lost" or "Draw" in the result's colour. */
export function ResultBadge({ result, children }: { result: Result; children?: string }) {
  return <span className={cx(styles.result, styles[result])}>{children ?? RESULT_LABELS[result]}</span>;
}

export const Tag = ({ children }: { children: string }) => <span className={styles.tag}>{children}</span>;

/** A chess title such as GM. */
export const PlayerTitle = ({ title }: { title?: string }) => (title ? <span className={styles.title}>{title}</span> : null);

/** The round symbol for a move rating. `kind` picks the colour, which may differ from the symbol. */
export function ClassBadge({ kind, symbol, flat }: { kind: Classification; symbol?: string; flat?: boolean }) {
  return (
    <span className={cx(styles.badge, flat && styles.flat)} style={{ background: `var(--${kind})` }}>
      {symbol ?? CLASSIFICATIONS[kind].symbol}
    </span>
  );
}
