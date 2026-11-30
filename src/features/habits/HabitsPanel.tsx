'use client';

import { useMemo } from 'react';
import { HABIT_MIN_GAMES, HABITS_DEPTH, PERIODS } from '@/lib/constants';
import { eligibleGames } from '@/lib/stats/habitRun';
import { toRecord } from '@/lib/stats/records';
import { useGameSession } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import type { StoredExample, StoredReport } from '@/types';
import { chooseCount, CountToggle } from './CountToggle';
import { HabitsIntro } from './HabitsIntro';
import { useHabits } from './HabitsProvider';
import { HabitsResults } from './HabitsResults';
import { HabitsRunning } from './HabitsRunning';
import styles from './Habits.module.css';

/** Opens an example in Replay at its move, quizzing it when it was a mistake. */
function useOpenExample(report: StoredReport | null) {
  const { openGame } = useGameSession();
  return (example: StoredExample) => {
    const kept = report?.gamesById[example.url];
    if (kept) openGame(toRecord(kept.g, kept.user), { ply: example.ply, panel: 'analysis', minDepth: HABITS_DEPTH, challengeAt: example.ply });
  };
}

export default function HabitsPanel() {
  const { data, period } = usePlayerSession();
  const habits = useHabits();
  const all = useMemo(() => eligibleGames(data.games), [data.games]);
  const choice = chooseCount(habits.count, all.length, (count) => !!habits.reportFor(count));
  const games = useMemo(() => all.slice(0, choice.slot), [all, choice.slot]);
  const report = habits.reportFor(choice.slot);
  const openExample = useOpenExample(report);
  const periodName = period === 'all' ? 'your history' : `the ${PERIODS[period].label}`;
  const toggle = <CountToggle choice={choice} gamesAvailable={all.length} period={periodName} onChange={habits.setCount} />;

  const view = () => {
    if (habits.run) return <HabitsRunning run={habits.run} onCancel={habits.cancel} onShowSoFar={habits.showSoFar} />;
    if (report)
      return (
        <HabitsResults
          report={report}
          toggle={toggle}
          canRerun={games.length >= HABIT_MIN_GAMES}
          onRerun={() => habits.rerun(games, choice.slot)}
          onOpen={openExample}
        />
      );
    return <HabitsIntro games={games} gamesAvailable={all.length} period={periodName} toggle={toggle} onStart={() => habits.start(games, choice.slot)} />;
  };
  return (
    <div className={styles.habits}>
      {view()}
      {habits.error && (
        <p className={styles.error} role="alert">
          {habits.error}
        </p>
      )}
    </div>
  );
}
