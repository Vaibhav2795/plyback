'use client';

import { TextToggle } from '@/components/ui/TextToggle';
import { PERIOD_ORDER, PERIODS } from '@/lib/constants';
import type { Period } from '@/types';

export interface PeriodTabsProps {
  value: Period;
  onChange: (period: Period) => void;
  disabled?: boolean;
  className?: string;
}

/** 7D / 30D / 90D / All Time. */
export function PeriodTabs({ value, onChange, disabled, className }: PeriodTabsProps) {
  const options = PERIOD_ORDER.map((period) => ({ value: period, label: PERIODS[period].button, disabled }));
  return <TextToggle label="Period" className={className} options={options} value={value} onChange={onChange} />;
}
