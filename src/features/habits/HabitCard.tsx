import { Card } from '@/components/ui/Card';
import { MiniBoard } from '@/components/ui/MiniBoard';
import text from '@/components/ui/text.module.css';
import { moveNumber } from '@/lib/chess/moves';
import { capitalize, plural } from '@/lib/format';
import type { Habit, StoredExample } from '@/types';
import styles from './Habits.module.css';

interface Props {
  habit: Habit<StoredExample>;
  totalGames: number;
  onOpen: (example: StoredExample) => void;
}

export function HabitCard({ habit, totalGames, onOpen }: Props) {
  const cost = habit.cost != null ? `costs ${Math.round(habit.cost)}% winning chances on average` : '';
  const facts = [`in ${habit.games} of ${plural(totalGames, 'game')}`, plural(habit.count, 'time'), cost].filter(Boolean).join(' · ');
  return (
    <Card className={styles.habit}>
      <h3>{habit.title}</h3>
      <p className={styles.facts}>{facts}</p>
      {habit.extra && <p className={text.small}>{capitalize(habit.extra)}</p>}
      <p className={styles.tip}>{habit.tip}</p>
      <div className={styles.examples}>
        {habit.examples.map((example) => (
          <button key={`${example.url}:${example.ply}`} type="button" className={styles.example} title={example.note} onClick={() => onOpen(example)}>
            <MiniBoard fen={example.fen} flipped={example.flip} className={styles.board} />
            <span>
              <b>
                {moveNumber(example.ply)} {example.san}
              </b>
              <span className={styles.note}>vs {example.opp}</span>
              <span className={styles.note}>{example.note}</span>
            </span>
          </button>
        ))}
      </div>
    </Card>
  );
}
