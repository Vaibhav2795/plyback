import { Card } from '@/components/ui/Card';
import { cx } from '@/components/ui/cx';
import text from '@/components/ui/text.module.css';
import { percent } from '@/lib/format';
import { endingCounts, tally } from '@/lib/stats/aggregate';
import { endReasonLabel } from '@/lib/stats/records';
import type { GameRecord, Result } from '@/types';
import styles from './Overview.module.css';

function Reasons({ games, result }: { games: GameRecord[]; result: Result }) {
  const rows = endingCounts(games, result);
  if (!rows.length) {
    return (
      <div className={cx(styles.entry, text.mute)}>
        <span>None</span>
        <span className={styles.count}>0</span>
      </div>
    );
  }
  return rows.map(({ reason, count }) => (
    <div key={reason} className={styles.entry}>
      <span>{endReasonLabel(reason)}</span>
      <span className={styles.count}>{count}</span>
    </div>
  ));
}

export function GameEndings({ games }: { games: GameRecord[] }) {
  const t = tally(games);
  return (
    <Card className={styles.span4}>
      <h3>How games end</h3>
      <div className={styles.ledger}>
        <p className={styles.ledgerHead}>Wins</p>
        <Reasons games={games} result="W" />
        <p className={styles.ledgerHead}>Losses</p>
        <Reasons games={games} result="L" />
        {t.d > 0 && (
          <>
            <p className={styles.ledgerHead}>Draws</p>
            <Reasons games={games} result="D" />
          </>
        )}
        <div className={cx(styles.entry, styles.total)}>
          <span>Decisive games</span>
          <span className={styles.count}>{percent(t.w + t.l, t.n)}%</span>
        </div>
      </div>
    </Card>
  );
}
