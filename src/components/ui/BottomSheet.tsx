'use client';

// A panel that slides up from the bottom. Closes on backdrop tap, Esc, or a downward swipe.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { cx } from './cx';
import styles from './BottomSheet.module.css';

const LEAVE_MS = 200;
/** Released past this share of its height, a dragged sheet closes. */
const CLOSE_FRACTION = 0.25;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Hides the title visually, for content that brings its own heading. */
  hideTitle?: boolean;
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Mounts while open and while sliding away. */
function usePresence(open: boolean) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  if (open && !mounted) setMounted(true);
  // Closing resets, so the next opening slides up again.
  if (!open && shown) setShown(false);
  useEffect(() => {
    if (open) {
      // Let the closed position paint first, so the slide-up animates.
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(frame);
    }
    const timer = setTimeout(() => setMounted(false), reducedMotion() ? 0 : LEAVE_MS);
    return () => clearTimeout(timer);
  }, [open]);
  return { mounted, shown };
}

/** Focus moves in on open, stays inside, returns to the opener on close; the page stops scrolling. */
function useFocusAndScroll(open: boolean, panel: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    // The panel itself takes focus: inside the dialog, but no focus ring on a button
    // the visitor never chose. Tab moves on to the first control.
    panel.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = overflow;
      opener?.focus?.({ preventScroll: true });
    };
  }, [open, panel]);
}

function trapTab(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'Tab') return;
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)];
  if (!items.length) return event.preventDefault();
  const [first, last] = [items[0], items[items.length - 1]];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/** Follows a downward drag, closing when it goes far enough. */
function useDragToClose(panel: React.RefObject<HTMLDivElement | null>, onClose: () => void) {
  const [offset, setOffset] = useState(0);
  const start = useRef<{ y: number; id: number } | null>(null);
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // Inside scrolled content the gesture belongs to the scroll.
    if ((panel.current?.scrollTop ?? 0) > 0 || (event.target as HTMLElement).closest('input, textarea, select')) return;
    start.current = { y: event.clientY, id: event.pointerId };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!start.current || start.current.id !== event.pointerId) return;
    const distance = Math.max(0, event.clientY - start.current.y);
    if (distance > 6 && !event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId);
    setOffset(distance);
  };
  const onPointerEnd = () => {
    if (!start.current) return;
    start.current = null;
    if (offset > (panel.current?.offsetHeight ?? Infinity) * CLOSE_FRACTION) onClose();
    setOffset(0);
  };
  return { offset, handlers: { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd } };
}

export function BottomSheet({ open, onClose, title, children, hideTitle }: Props) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const { mounted, shown } = usePresence(open);
  const drag = useDragToClose(panel, onClose);
  useFocusAndScroll(open, panel);
  if (!mounted) return null;
  return (
    <div className={cx(shown && open && styles.shown, !open && styles.leaving, drag.offset > 0 && styles.dragging)}>
      <div className={styles.backdrop} onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={drag.offset ? { transform: `translateY(${drag.offset}px)` } : undefined}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            onClose();
          }
          trapTab(event);
        }}
        {...drag.handlers}
      >
        <div className={styles.handle} aria-hidden="true" />
        <h2 id={titleId} className={styles.title} hidden={hideTitle}>
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}
