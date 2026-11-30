'use client';

import { useEffect } from 'react';
import { dismissToast, useToast } from './undoStore';
import styles from './UndoToast.module.css';

/** The app's one toast: "Undo" after a removal, "Refresh" for a new version. */
export function UndoToast() {
  const toast = useToast();
  useEffect(() => {
    if (!toast || toast.duration == null) return;
    const timer = setTimeout(() => dismissToast(toast.id), toast.duration);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <div className={styles.region} role="status" aria-live="polite">
      {toast && (
        <div className={styles.toast} key={toast.id}>
          <span>{toast.message}</span>
          {toast.actionLabel && (
            <button
              type="button"
              className={styles.undo}
              onClick={() => {
                toast.action?.();
                dismissToast(toast.id);
              }}
            >
              {toast.actionLabel}
            </button>
          )}
          {toast.duration == null && (
            <button type="button" className={styles.dismiss} aria-label="Dismiss" onClick={() => dismissToast(toast.id)}>
              ×
            </button>
          )}
        </div>
      )}
    </div>
  );
}
