import type { CSSProperties } from 'react';
import styles from './Spinner.module.css';

/** `inline` places it within a line of text, with the given size and baseline offset. */
export function Spinner({ inline }: { inline?: { size?: number; offset?: number; gap?: number } }) {
  const style: CSSProperties | undefined = inline && {
    display: 'inline-block',
    width: inline.size,
    height: inline.size,
    verticalAlign: inline.offset,
    marginRight: inline.gap,
  };
  return <span className={styles.spinner} style={style} aria-hidden="true" />;
}
