'use client';

// A small "i" button that explains a stat in a tooltip, in place of a note under it.
// Mouse: shows on hover. Keyboard: shows on focus. Touch (or a click): tap to open, tap outside
// or Esc to close. The tooltip is always in the page (hidden when closed) so aria-describedby
// works, and it is placed in the body with fixed positioning: below the button, or above when
// there is no room, and kept inside the screen sideways.
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './cx';
import styles from './InfoTip.module.css';

const GAP = 6;
const EDGE = 8;

const noSubscribe = () => () => {};
/** False during server rendering and hydration, true after: the portal needs document.body. */
const useMounted = () =>
  useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );

/** Puts the tooltip under the button (or above it near the bottom), within the screen. */
export function placeTip(anchor: DOMRect, tip: { width: number; height: number }, view: { width: number; height: number }) {
  const left = Math.min(Math.max(EDGE, anchor.left + anchor.width / 2 - tip.width / 2), Math.max(EDGE, view.width - tip.width - EDGE));
  const below = anchor.bottom + GAP;
  const above = below + tip.height > view.height - EDGE && anchor.top - GAP - tip.height >= EDGE;
  return { left, top: above ? anchor.top - GAP - tip.height : below, above };
}

export function InfoTip({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = hovered || focused || pinned;
  const mounted = useMounted();

  // Placed straight on the element (no state), and again on scroll and resize while open.
  useLayoutEffect(() => {
    const el = tip.current;
    if (!open || !el || !button.current) return;
    const place = () => {
      if (!button.current) return;
      const spot = placeTip(button.current.getBoundingClientRect(), el.getBoundingClientRect(), { width: innerWidth, height: innerHeight });
      el.style.left = `${spot.left}px`;
      el.style.top = `${spot.top}px`;
      el.dataset.side = spot.above ? 'above' : 'below';
    };
    place();
    addEventListener('resize', place);
    addEventListener('scroll', place, true);
    return () => {
      removeEventListener('resize', place);
      removeEventListener('scroll', place, true);
    };
  }, [open, mounted]);

  // While open: a tap elsewhere or Esc closes it. Esc is taken first, so a sheet around the
  // button stays open until the next Esc.
  useEffect(() => {
    if (!open) return;
    const close = () => {
      setPinned(false);
      setHovered(false);
      setFocused(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!button.current?.contains(event.target as Node)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className={cx(styles.button, className)}
        aria-label={label}
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => setPinned((p) => !p)}
        onPointerEnter={(event) => event.pointerType === 'mouse' && setHovered(true)}
        onPointerLeave={(event) => event.pointerType === 'mouse' && setHovered(false)}
        // Keyboard focus only: a tap focuses the button too, and is handled by the click.
        onFocus={(event) => event.currentTarget.matches(':focus-visible') && setFocused(true)}
        onBlur={() => setFocused(false)}
      >
        i
      </button>
      {mounted &&
        createPortal(
          <div ref={tip} id={id} role="tooltip" className={styles.tip} hidden={!open}>
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}
