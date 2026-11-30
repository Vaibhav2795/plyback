import type { ReactNode } from 'react';
import { Card } from './Card';
import { cx } from './cx';
import styles from './EmptyState.module.css';

export function EmptyState({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <Card className={cx(styles.empty, className)}>
      <b>{title}</b>
      {children}
    </Card>
  );
}
