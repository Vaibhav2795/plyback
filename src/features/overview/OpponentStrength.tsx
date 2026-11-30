import { Card } from '@/components/ui/Card';
import { cx } from '@/components/ui/cx';
import { tableStyles } from '@/components/ui/Table';
import text from '@/components/ui/text.module.css';
import { opponentStrength } from '@/lib/stats/aggregate';
import type { GameRecord } from '@/types';
import styles from './Overview.module.css';

export function OpponentStrength({ games }: { games: GameRecord[] }) {
  return (
    <Card className={styles.span4}>
      <h3>Opponent strength</h3>
      <div className={styles.ledger}>
        <div className={cx(styles.entry, styles.three, styles.columns)}>
          <span>Rating gap</span>
          <span className={styles.count}>Games</span>
          <span className={styles.count}>Score</span>
        </div>
        {opponentStrength(games).map(({ label, range, tally }) => (
          <div key={label} className={cx(styles.entry, styles.three)}>
            <span>
              {label}
              <span className={tableStyles.sub}>{range}</span>
            </span>
            <span className={styles.count}>{tally.n}</span>
            <span className={styles.count}>
              <b>{tally.n ? `${tally.score.toFixed(0)}%` : '–'}</b>
            </span>
          </div>
        ))}
      </div>
      <p className={text.small} style={{ margin: '10px 0 0' }}>
        Opponent&apos;s rating minus yours at the time.
      </p>
    </Card>
  );
}
