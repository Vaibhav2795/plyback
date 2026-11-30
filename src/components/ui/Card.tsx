import type { HTMLAttributes, ReactNode, Ref } from 'react';
import { cx } from './cx';
import styles from './Card.module.css';

export function Card({ flush, className, ref, ...rest }: HTMLAttributes<HTMLDivElement> & { flush?: boolean; ref?: Ref<HTMLDivElement> }) {
  return <div ref={ref} className={cx(styles.card, flush && styles.flush, className)} {...rest} />;
}

/** A title on the left with controls on the right. */
export function CardHeader({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx(styles.header, className)}>{children}</div>;
}
