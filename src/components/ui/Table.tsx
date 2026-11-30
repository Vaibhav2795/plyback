import type { ReactNode, TableHTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './Table.module.css';

export { styles as tableStyles };

/**
 * A table that scrolls sideways when it does not fit. `scroll={false}` drops that, for tables
 * that always fit and need sticky rows (a scrolling wrapper would stop them sticking).
 */
export function Table({
  flush,
  className,
  children,
  wrapperClassName,
  scroll = true,
  ...rest
}: TableHTMLAttributes<HTMLTableElement> & { flush?: boolean; wrapperClassName?: string; scroll?: boolean; children: ReactNode }) {
  return (
    <div className={cx(scroll && styles.scroll, wrapperClassName)}>
      <table className={cx(styles.table, flush && styles.flush, className)} {...rest}>
        {children}
      </table>
    </div>
  );
}
