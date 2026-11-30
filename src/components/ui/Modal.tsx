'use client';

import { useEffect, useId, type ReactNode } from 'react';
import { useEventListener } from '@/hooks/useEventListener';
import { Button } from './Button';
import { registerDialog } from './overlays';
import { cx } from './cx';
import styles from './Modal.module.css';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  closeOnEscape?: boolean;
}

/** A centred dialog. Clicking the backdrop or pressing Escape closes it. */
export function Modal({ title, onClose, children, className, closeOnEscape = true }: Props) {
  const headingId = useId();
  useEffect(registerDialog, []);
  useEventListener('keydown', (event) => closeOnEscape && event.key === 'Escape' && onClose());
  return (
    <div className={styles.backdrop} onClick={(event) => event.target === event.currentTarget && onClose()} role="presentation">
      <div className={cx(styles.dialog, className)} role="dialog" aria-modal="true" aria-labelledby={headingId}>
        <div className={styles.header}>
          <h3 id={headingId}>{title}</h3>
          <Button onClick={onClose}>Close</Button>
        </div>
        {children}
      </div>
    </div>
  );
}
