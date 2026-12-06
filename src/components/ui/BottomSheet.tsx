'use client';

// A panel that slides up from the bottom. Closes on backdrop tap, Esc, or a swipe down.
// Moves on springs: it follows the finger 1:1, a flick carries on at the finger's speed, and it can
// be caught mid-way while opening or closing.
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { project, rubberband, spring, velocityOf } from './spring';
import styles from './BottomSheet.module.css';

/** Released with its flick heading past this share of its height, the sheet closes. */
const CLOSE_FRACTION = 0.5;
/** Movement before a press becomes a drag, so taps on rows stay taps. */
const DRAG_SLOP = 6;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])';
// Apple's values: settle without bounce when opening or closing; a little bounce only after a flick.
const SETTLE = { damping: 1, response: 0.35 };
const AFTER_FLICK = { damping: 0.8, response: 0.3 };

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Hides the title visually, for content that brings its own heading. */
  hideTitle?: boolean;
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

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

/**
 * The sheet's position (0 = fully open, its height = off screen), drawn straight to the DOM each frame.
 * Opening and closing are springs from wherever it is now; dragging and flicking hand over to them.
 */
function useSheetMotion(open: boolean, onClose: () => void) {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const panel = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const y = useRef<number | null>(null);
  const stop = useRef<() => void>(() => {});
  /** The finger's speed when a flick closed the sheet, so the close carries on at it. */
  const handoff = useRef(0);

  const height = () => panel.current?.offsetHeight || 1;
  const draw = (value: number) => {
    y.current = value;
    if (panel.current) panel.current.style.transform = `translate3d(0, ${value}px, 0)`;
    if (backdrop.current) backdrop.current.style.opacity = String(Math.min(1, Math.max(0, 1 - value / height())));
  };
  const moveTo = (target: number, velocity = 0, feel = SETTLE, done?: () => void) => {
    stop.current();
    if (reducedMotion()) {
      draw(target);
      done?.();
      return;
    }
    stop.current = spring({ from: y.current ?? height(), to: target, velocity, ...feel, onUpdate: draw, onDone: done });
  };

  // Open: up from below (or from wherever a closing sheet was caught). Close: down, then unmount.
  useLayoutEffect(() => {
    if (!mounted) return;
    if (open) {
      if (y.current === null) draw(height());
      moveTo(0);
    } else {
      moveTo(height(), handoff.current, SETTLE, () => {
        y.current = null;
        setMounted(false);
      });
      handoff.current = 0;
    }
  }, [open, mounted]); // eslint-disable-line react-hooks/exhaustive-deps -- runs on open/close only
  useEffect(() => () => stop.current(), []);

  // Dragging.
  const drag = useRef<{ id: number; startY: number; base: number; dragging: boolean; samples: { y: number; t: number }[] } | null>(null);
  const scrollable = () => !!panel.current && panel.current.scrollHeight > panel.current.clientHeight + 1;
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!open || (event.pointerType === 'mouse' && event.button !== 0)) return;
    // Inside scrolled content, or in a text field, the gesture belongs to them.
    if ((panel.current?.scrollTop ?? 0) > 0 || (event.target as HTMLElement).closest('input, textarea, select')) return;
    // Catch it where it is, even mid-animation.
    stop.current();
    drag.current = { id: event.pointerId, startY: event.clientY, base: y.current ?? 0, dragging: false, samples: [] };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const dy = event.clientY - d.startY;
    if (!d.dragging) {
      if (Math.abs(dy) < DRAG_SLOP) return;
      // Upwards in content that scrolls is a scroll, not a drag.
      if (dy < 0 && scrollable()) {
        drag.current = null;
        moveTo(0);
        return;
      }
      d.dragging = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const raw = d.base + dy;
    // Down: 1:1. Up past fully open: it gives a little, more slowly the further it goes.
    draw(raw >= 0 ? raw : rubberband(raw, height()));
    d.samples.push({ y: event.clientY, t: event.timeStamp });
    if (d.samples.length > 20) d.samples.shift();
  };
  const onPointerEnd = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.dragging) {
      // A press that caught it mid-animation: carry on opening.
      if (y.current) moveTo(0);
      return;
    }
    const velocity = d.samples.length > 1 ? velocityOf(d.samples) : 0;
    // Where the flick would come to rest decides, not just where the finger let go.
    if ((y.current ?? 0) + project(velocity) > height() * CLOSE_FRACTION && velocity >= 0) {
      handoff.current = velocity;
      onClose();
    } else {
      moveTo(0, velocity, Math.abs(velocity) > 300 ? AFTER_FLICK : SETTLE);
    }
  };
  return {
    mounted,
    panel,
    backdrop,
    handlers: { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd },
  };
}

export function BottomSheet({ open, onClose, title, children, hideTitle }: Props) {
  const titleId = useId();
  const { mounted, panel, backdrop, handlers } = useSheetMotion(open, onClose);
  useFocusAndScroll(open, panel);
  if (!mounted) return null;
  return (
    <div>
      <div ref={backdrop} className={styles.backdrop} onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            onClose();
          }
          trapTab(event);
        }}
        {...handlers}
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
