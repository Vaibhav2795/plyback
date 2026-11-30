import { TextButton } from '@/components/ui/Button';
import { cx } from '@/components/ui/cx';
import { EmptyState } from '@/components/ui/EmptyState';
import text from '@/components/ui/text.module.css';
import { longDate, plural, shortDate } from '@/lib/format';
import type { StoredExample, StoredReport } from '@/types';
import { HabitCard } from './HabitCard';
import styles from './Habits.module.css';

function statsLine(report: StoredReport) {
  return [
    report.accuracy != null ? `Average accuracy ${report.accuracy.toFixed(1)}` : '',
    report.winning ? `Winning positions converted ${report.winningWon} of ${report.winning}` : '',
    ...report.phases.filter((p) => p.accuracy != null).map((p) => `${p.name} ${(p.accuracy as number).toFixed(0)}`),
  ]
    .filter(Boolean)
    .join(' · ');
}

interface Props {
  report: StoredReport;
  toggle: React.ReactNode;
  canRerun: boolean;
  onRerun: () => void;
  onOpen: (example: StoredExample) => void;
}

export function HabitsResults({ report, toggle, canRerun, onRerun, onOpen }: Props) {
  const span = shortDate(report.from) === shortDate(report.to) ? shortDate(report.to) : `${shortDate(report.from)} – ${shortDate(report.to)}`;
  return (
    <div className={styles.results}>
      <div className={styles.head}>
        <h2>Your habits</h2>
        {toggle}
      </div>
      <p className={styles.summary}>
        Based on {plural(report.games, 'game')} ({span}) ·{' '}
        <TextButton className={styles.rerun} disabled={!canRerun} onClick={onRerun}>
          re-run
        </TextButton>
      </p>
      <p className={text.small}>
        Analysed {longDate(report.at)}
        {report.partialOf ? ` · partial: ${report.games} of ${report.partialOf} games` : ''}
      </p>
      <p className={cx(text.small)}>{statsLine(report)}</p>
      {report.habits.length ? (
        report.habits.slice(0, 6).map((habit) => <HabitCard key={habit.id} habit={habit} totalGames={report.games} onOpen={onOpen} />)
      ) : (
        <EmptyState title="No bad habits stood out">
          <p>
            Nice work: no mistake came up often enough in {report.games === 1 ? 'this game' : `these ${report.games} games`} to call it a habit. Play a few more
            and check again.
          </p>
        </EmptyState>
      )}
    </div>
  );
}
