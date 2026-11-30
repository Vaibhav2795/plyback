import { cx } from './cx';
import styles from './ColourChip.module.css';

/**
 * A 10px square in a player's colour. With `label` it is announced on its own ("Played white");
 * without, it is decoration beside a visible "White" or "Black".
 */
export function ColourChip({ colour, label, className }: { colour: 'white' | 'black'; label?: string; className?: string }) {
  return (
    <span
      className={cx(styles.chip, colour === 'black' && styles.black, className)}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    />
  );
}
