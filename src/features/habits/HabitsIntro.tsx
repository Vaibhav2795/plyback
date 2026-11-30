import { useMemo } from 'react';
import { Button } from '@/components/ui/Button';
import text from '@/components/ui/text.module.css';
import { HABIT_COUNTS, HABIT_MIN_GAMES } from '@/lib/constants';
import { plural } from '@/lib/format';
import { estimateDuration, positionsToAnalyse } from '@/lib/stats/habitRun';
import type { GameRecord } from '@/types';
import styles from './Habits.module.css';

const PREVIEW = 'Hanging pieces · Missed tactics · Time trouble · Collapses from winning positions · Opening slips';

interface Props {
  games: GameRecord[];
  gamesAvailable: number;
  period: string;
  toggle: React.ReactNode;
  onStart: () => void;
}

export function HabitsIntro({ games, gamesAvailable, period, toggle, onStart }: Props) {
  const enough = games.length >= HABIT_MIN_GAMES;
  const positions = useMemo(() => positionsToAnalyse(games), [games]);
  const limited = gamesAvailable < HABIT_COUNTS[HABIT_COUNTS.length - 1];
  return (
    <div className={styles.intro}>
      <h2>Your habits</h2>
      <p className={styles.lead}>Stockfish replays your recent games on this device and finds the mistakes you keep repeating.</p>
      <p className={styles.what}>{PREVIEW}</p>
      {toggle}
      {limited && (
        <p className={text.small}>
          Only {plural(gamesAvailable, 'game')} in {period}. Choose a longer period for more.
        </p>
      )}
      <div className={styles.actions}>
        <Button variant="primary" disabled={!enough} onClick={onStart}>
          Find my habits ({plural(games.length, 'game')})
        </Button>
        {enough && <span className={text.small}>{estimateDuration(positions)}</span>}
      </div>
      <p className={text.small}>
        {enough ? 'Uses this device’s processor, and works best with the tab kept open.' : 'At least 5 games are needed to spot a habit.'}
      </p>
    </div>
  );
}
