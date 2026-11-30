import type { ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { cx } from '@/components/ui/cx';
import text from '@/components/ui/text.module.css';
import { PERIODS, SITE_NAMES } from '@/lib/constants';
import { averageAccuracy, tally, winStreaks } from '@/lib/stats/aggregate';
import type { GameRecord, Period, Platform } from '@/types';
import { SignedChange } from './SignedChange';
import styles from './Overview.module.css';

function Tile({ label, value, note }: { label: string; value: ReactNode; note: ReactNode }) {
  return (
    <Card className={cx(styles.kpi, styles.span3)}>
      <span className={styles.label}>{label}</span>
      <b>{value}</b>
      <span className={text.small}>{note}</span>
    </Card>
  );
}

interface Comparison {
  period: Period;
  current: number;
  previous: number | null;
  digits?: number;
  unit?: string;
}

function VersusPrevious({ period, current, previous, digits, unit }: Comparison) {
  if (period === 'all' || previous == null) return <span className={text.mute}>{period === 'all' ? 'All games loaded' : 'No earlier games to compare'}</span>;
  return (
    <>
      <SignedChange value={current - previous} digits={digits} unit={unit} /> <span className={text.mute}>vs. {PERIODS[period].previous}</span>
    </>
  );
}

interface Props {
  games: GameRecord[];
  previous: GameRecord[];
  period: Period;
  platform: Platform;
}

export function StatTiles({ games, previous, period, platform }: Props) {
  const now = tally(games);
  const before = tally(previous);
  const accuracy = averageAccuracy(games);
  const streaks = winStreaks(games);
  const had = previous.length > 0;
  return (
    <>
      <Tile label="Games" value={now.n} note={<VersusPrevious period={period} current={now.n} previous={had ? before.n : null} />} />
      <Tile
        label="Score"
        value={`${now.score.toFixed(1)}%`}
        note={<VersusPrevious period={period} current={now.score} previous={had ? before.score : null} digits={1} unit=" pts" />}
      />
      <Tile
        label="Accuracy"
        value={accuracy != null ? accuracy.toFixed(1) : '–'}
        note={
          accuracy != null ? (
            <VersusPrevious period={period} current={accuracy} previous={averageAccuracy(previous)} digits={1} />
          ) : (
            <span className={text.mute}>No {SITE_NAMES[platform]} reviews</span>
          )
        }
      />
      <Tile label="Longest win streak" value={streaks.longest} note={<span className={text.mute}>Current streak: {streaks.current}</span>} />
    </>
  );
}
