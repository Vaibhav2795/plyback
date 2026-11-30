'use client';

import { useEffect } from 'react';
import { Card } from '@/components/ui/Card';
import { cx } from '@/components/ui/cx';
import text from '@/components/ui/text.module.css';
import { timeControlLabel } from '@/lib/chess/timeControl';
import { mostPlayed, speedsFor } from '@/lib/stats/aggregate';
import { useSessionState } from '@/state/sessionMemory';
import type { GameRecord, PlayerStats, StatsKey } from '@/types';
import { RatingTrendChart } from './RatingTrendChart';
import { SignedChange } from './SignedChange';
import styles from './Overview.module.css';

interface SpeedProps {
  speed: string;
  games: GameRecord[];
  stats: PlayerStats | null;
  selected: boolean;
  onSelect: () => void;
}

function SpeedButton({ speed, games, stats, selected, onSelect }: SpeedProps) {
  const entry = stats?.[`chess_${speed}` as StatsKey];
  const played = games.filter((g) => g.timeClass === speed).sort((a, b) => a.endedAt - b.endedAt);
  const change = played.length >= 2 ? Number(played[played.length - 1].rating) - Number(played[0].rating) : null;
  return (
    <button type="button" className={styles.speed} aria-pressed={selected} disabled={!played.length} onClick={onSelect}>
      <span className={styles.label}>{timeControlLabel(speed)}</span>
      <b>{entry?.last?.rating ?? played[played.length - 1]?.rating ?? '–'}</b>
      <span className={text.small}>
        {change != null ? (
          <>
            <SignedChange value={change} /> this period
          </>
        ) : played.length ? (
          `${played.length} game`
        ) : (
          'No games'
        )}
        {entry?.best ? ` · best ${entry.best.rating}` : ''}
      </span>
    </button>
  );
}

/** Rating per speed, with a trend chart for the selected one. `owner` resets the choice. */
export function RatingCard({ games, stats, owner }: { games: GameRecord[]; stats: PlayerStats | null; owner: string }) {
  const { shown, played } = speedsFor(games, (speed) => !!stats?.[`chess_${speed}` as StatsKey]);
  const [chosen, setChosen] = useSessionState<string | null>('overview.speed', null, owner);
  const speed = chosen && played.includes(chosen) ? chosen : mostPlayed(games, played);
  // The speed stays selected across periods for as long as there are games in it.
  useEffect(() => {
    if (speed && speed !== chosen) setChosen(speed);
  }, [speed, chosen, setChosen]);
  const points = games.filter((g) => g.timeClass === speed).sort((a, b) => a.endedAt - b.endedAt);
  return (
    <Card className={cx(styles.span12, styles.chartCard)} flush>
      <div className={styles.speeds}>
        <div className={styles.speedsTitle}>
          <h3>Rating</h3>
          <span className={text.small}>Hover the line for details</span>
        </div>
        {shown.map((option) => (
          <SpeedButton key={option} speed={option} games={games} stats={stats} selected={option === speed} onSelect={() => setChosen(option)} />
        ))}
      </div>
      <RatingTrendChart points={points} speed={speed} />
    </Card>
  );
}
