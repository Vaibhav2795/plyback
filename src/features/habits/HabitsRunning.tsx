import { Button } from '@/components/ui/Button';
import text from '@/components/ui/text.module.css';
import type { HabitRun } from './HabitsProvider';
import styles from './Habits.module.css';

export function HabitsRunning({ run, onCancel, onShowSoFar }: { run: HabitRun; onCancel: () => void; onShowSoFar: () => void }) {
  const { progress } = run;
  // Reused games count as done, so the bar starts where the work really begins.
  const inFlight = progress?.total ? (progress.positions / progress.total) * (progress.games - progress.reused) : 0;
  const percent = progress ? Math.min(100, Math.round(((progress.reused + inFlight) / progress.games) * 100)) : 0;
  return (
    <div className={styles.intro}>
      <h2>Your habits</h2>
      <b role="status">{progress ? `Game ${Math.min(progress.games, progress.finished + 1)} of ${progress.games}` : 'Loading the engine…'}</b>
      <div className={styles.progress} aria-live="polite">
        <span className={styles.track} role="progressbar" aria-label="Analysis progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <i style={{ width: `${percent}%` }} />
        </span>
        <span>{percent}%</span>
      </div>
      <span className={text.small}>{run.current}</span>
      <span className={text.small}>{run.remaining}</span>
      {!!progress?.reused && <span className={text.small}>{progress.reused} already analysed, skipping</span>}
      <div className={styles.actions}>
        <Button onClick={onCancel}>Cancel</Button>
        {!!progress?.finished && <Button onClick={onShowSoFar}>Show results so far</Button>}
      </div>
    </div>
  );
}
