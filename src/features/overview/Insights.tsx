import { Card } from '@/components/ui/Card';
import { cx } from '@/components/ui/cx';
import text from '@/components/ui/text.module.css';
import { insights } from '@/lib/stats/insights';
import type { GameRecord } from '@/types';
import styles from './Overview.module.css';

export function Insights({ games }: { games: GameRecord[] }) {
  const found = insights(games);
  return (
    <Card className={styles.span4}>
      <h3>Insights</h3>
      {found.length ? (
        <div className={styles.ledger}>
          {found.map((sentence) => (
            <div key={sentence} className={cx(styles.entry, styles.insight)}>
              <span>{sentence}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className={text.small}>Play a few more games in this period for personal insights.</p>
      )}
    </Card>
  );
}
