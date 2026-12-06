'use client';

import { memo, useEffect, useRef } from 'react';
import { cx } from '@/components/ui/cx';
import { CLASSIFICATIONS } from '@/lib/constants';
import type { Classification, Review } from '@/types';
import { useReview } from '../ReviewProvider';
import { MOVE_MARKS } from './coach';
import { useLongPress } from './useLongPress';
import styles from './MobileReplay.module.css';

interface MoveProps {
  ply: number;
  label: string;
  rating?: Classification;
  current: boolean;
  onSelect: (ply: number) => void;
  itemRef: (el: HTMLLIElement | null) => void;
}

const Move = memo(function Move({ ply, label, rating, current, onSelect, itemRef }: MoveProps) {
  const mark = rating ? MOVE_MARKS[rating] : undefined;
  return (
    <li ref={itemRef}>
      <button
        type="button"
        aria-current={current ? 'step' : undefined}
        aria-label={`${label}${rating ? `, ${CLASSIFICATIONS[rating].label.toLowerCase()}` : ''}`}
        className={cx(styles.move, current && styles.current)}
        onClick={() => onSelect(ply)}
      >
        {label}
        {mark && (
          <sup className={styles.mark} style={rating === 'best' ? undefined : { color: `var(--${rating})` }}>
            {mark}
          </sup>
        )}
      </button>
    </li>
  );
});

/** ‹ moves › : tap a move to jump; hold ‹ or › to go to the start or the end. */
export function MoveStrip({ review }: { review: Review }) {
  const { board, go, back, forward } = useReview();
  const list = useRef<HTMLOListElement>(null);
  const items = useRef<(HTMLLIElement | null)[]>([]);
  const refs = useRef<((el: HTMLLIElement | null) => void)[]>([]);
  const refFor = (i: number) => (refs.current[i] ??= (el) => void (items.current[i] = el));
  const end = review.moves.length;
  const previous = useLongPress(back, () => go(0));
  const next = useLongPress(forward, () => go(end));

  // Keep the current move in the middle of the strip (the strip scrolls, never the page).
  useEffect(() => {
    const strip = list.current;
    const item = items.current[board.ply - 1];
    if (!strip) return;
    if (!item) return void strip.scrollTo({ left: 0 });
    strip.scrollTo({ left: item.offsetLeft - strip.clientWidth / 2 + item.clientWidth / 2, behavior: 'smooth' });
  }, [board.ply]);

  return (
    <div className={styles.strip}>
      <button
        type="button"
        className={styles.step}
        aria-label="Previous move (hold for the start)"
        disabled={board.ply === 0 && !board.variation}
        {...previous}
      >
        ‹
      </button>
      <ol ref={list} className={`${styles.moves} scroll-fade`} aria-label="Moves">
        {review.moves.map((move, i) => (
          <Move
            key={i}
            ply={i + 1}
            label={`${i % 2 ? '' : `${i / 2 + 1}.`}${move.san}`}
            rating={review.rated[i]?.classification}
            current={board.ply === i + 1}
            onSelect={go}
            itemRef={refFor(i)}
          />
        ))}
      </ol>
      <button
        type="button"
        className={styles.step}
        aria-label="Next move (hold for the end)"
        disabled={board.ply >= end && !board.variation && !board.challenge}
        {...next}
      >
        ›
      </button>
    </div>
  );
}
