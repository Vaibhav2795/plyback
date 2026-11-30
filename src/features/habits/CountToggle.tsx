import { TextToggle } from '@/components/ui/TextToggle';
import { HABIT_COUNTS } from '@/lib/constants';
import { plural } from '@/lib/format';

export interface Choice {
  options: { count: number; available: boolean }[];
  selected: number | null;
  /** Which saved report and run size this choice refers to. */
  slot: number;
}

/** An option needs enough games, or a report already saved for it. */
export function chooseCount(wanted: number, gamesAvailable: number, hasReport: (count: number) => boolean): Choice {
  const options = HABIT_COUNTS.map((count) => ({ count: count as number, available: count <= gamesAvailable || hasReport(count) }));
  const usable = options.filter((o) => o.available).map((o) => o.count);
  const selected = usable.includes(wanted) ? wanted : (usable[usable.length - 1] ?? null);
  return { options, selected, slot: selected ?? HABIT_COUNTS[0] };
}

export function CountToggle({
  choice,
  gamesAvailable,
  period,
  onChange,
}: {
  choice: Choice;
  gamesAvailable: number;
  period: string;
  onChange: (count: number) => void;
}) {
  const options = choice.options.map((o) => ({
    value: o.count,
    label: `Last ${o.count}`,
    disabled: !o.available,
    tooltip: o.available ? '' : `Only ${plural(gamesAvailable, 'game')} in ${period}`,
  }));
  return <TextToggle label="Number of games" options={options} value={choice.selected} onChange={onChange} />;
}
