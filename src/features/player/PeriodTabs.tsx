'use client';

import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { PERIOD_ORDER, PERIODS } from '@/lib/constants';
import type { Period } from '@/types';

export interface PeriodTabsProps {
  value: Period;
  onChange: (period: Period) => void;
  disabled?: boolean;
  className?: string;
}

/** 7D / 30D / 90D / All Time: a boxed control, so it doesn't read as a second row of tabs. */
export function PeriodTabs({ value, onChange, disabled, className }: PeriodTabsProps) {
  const options = PERIOD_ORDER.map((period) => ({ value: period, label: PERIODS[period].button, disabled }));
  return <SegmentedControl label="Period" className={className} options={options} value={value} onChange={onChange} />;
}
