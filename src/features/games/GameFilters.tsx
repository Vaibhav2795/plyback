'use client';

import { Input } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { timeControlLabel } from '@/lib/chess/timeControl';
import type { GameFilterValues } from '@/lib/stats/aggregate';
import styles from './Games.module.css';

const RESULTS = [
  { value: '', label: 'All' },
  { value: 'W', label: 'Won' },
  { value: 'L', label: 'Lost' },
  { value: 'D', label: 'Drawn' },
] as const;
const COLOURS = [
  { value: '', label: 'Both' },
  { value: 'white', label: 'White' },
  { value: 'black', label: 'Black' },
] as const;

interface Props {
  filters: GameFilterValues;
  speeds: string[];
  onChange: (change: Partial<GameFilterValues>) => void;
}

/** Search, time control, result and colour. */
export function GameFilters({ filters, speeds, onChange }: Props) {
  const speedOptions = [{ value: '', label: 'All' }, ...speeds.map((s) => ({ value: s, label: timeControlLabel(s) }))];
  return (
    <div className={styles.filters}>
      <Input
        type="search"
        className={styles.search}
        placeholder="Search opponent or opening"
        aria-label="Search opponent or opening"
        value={filters.query}
        onChange={(e) => onChange({ query: e.target.value })}
      />
      {/* On phones the three share one row that scrolls sideways, instead of three rows. */}
      <div className={`${styles.groups} scroll-fade`}>
        <SegmentedControl label="Time control" options={speedOptions} value={filters.speed} onChange={(speed) => onChange({ speed })} />
        <SegmentedControl label="Result" options={RESULTS} value={filters.result as ''} onChange={(result) => onChange({ result })} />
        <SegmentedControl label="Colour" options={COLOURS} value={filters.colour as ''} onChange={(colour) => onChange({ colour })} />
      </div>
    </div>
  );
}
