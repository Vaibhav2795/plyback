import { cx } from '@/components/ui/cx';
import text from '@/components/ui/text.module.css';

/** "+3.2 pts" in green, "−1" in red. */
export function SignedChange({ value, digits = 0, unit = '' }: { value: number; digits?: number; unit?: string }) {
  if (Number.isNaN(value)) return null;
  const sign = value > 0 ? '+' : value < 0 ? '−' : '±';
  return (
    <span className={cx(value > 0 && text.up, value < 0 && text.down)}>
      {sign}
      {Math.abs(value).toFixed(digits)}
      {unit}
    </span>
  );
}
