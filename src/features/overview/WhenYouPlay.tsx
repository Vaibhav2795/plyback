'use client';

import type { CSSProperties } from 'react';
import { Card, CardHeader } from '@/components/ui/Card';
import { cx } from '@/components/ui/cx';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import text from '@/components/ui/text.module.css';
import { byTimeOfDay, byWeekday, type Slot } from '@/lib/stats/aggregate';
import { useSessionState } from '@/state/sessionMemory';
import type { GameRecord } from '@/types';
import styles from './Overview.module.css';

const VIEWS = [
  { value: 'hours', label: 'Time of day' },
  { value: 'days', label: 'Weekday' },
] as const;

function SlotChart({ slots }: { slots: Slot[] }) {
  return (
    <div className={styles.slots} style={{ '--n': slots.length } as CSSProperties}>
      {slots.map((slot) => {
        const { n, score } = slot.tally;
        return (
          <div key={slot.label} className={styles.slot} title={`${slot.full}: ${n} games, ${score.toFixed(0)}% score`}>
            <span className={styles.slotScore}>{n ? `${score.toFixed(0)}%` : '–'}</span>
            <div className={styles.slotBar}>
              <i className={cx(slot.best && styles.best)} style={{ height: `${n ? Math.max(3, score) : 0}%` }} />
            </div>
            <span className={styles.slotLabel}>{slot.label}</span>
            <span className={styles.slotGames}>{n} g</span>
          </div>
        );
      })}
    </div>
  );
}

export function WhenYouPlay({ games }: { games: GameRecord[] }) {
  const [view, setView] = useSessionState<'hours' | 'days'>('overview.when', 'hours', games);
  return (
    <Card className={styles.span8}>
      <CardHeader>
        <h3>When you play best</h3>
        <SegmentedControl label="Group by" options={VIEWS} value={view} onChange={setView} />
      </CardHeader>
      <SlotChart slots={view === 'hours' ? byTimeOfDay(games) : byWeekday(games)} />
      <p className={text.small} style={{ margin: '8px 0 0' }}>
        Bar height = score · highlighted bar = your best slot (3+ games) · local time.
      </p>
    </Card>
  );
}
