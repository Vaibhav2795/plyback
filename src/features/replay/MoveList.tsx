'use client';

import { memo, useEffect, useRef } from 'react';
import { CLASSIFICATIONS, ERROR_CLASSES } from '@/lib/constants';
import type { Classification, Review } from '@/types';
import { useReview } from './ReviewProvider';
import styles from './Below.module.css';

interface MoveProps {
  ply: number;
  san: string;
  rating: Classification | undefined;
  current: boolean;
  onSelect: (ply: number) => void;
}

const Move = memo(function Move({ ply, san, rating, current, onSelect }: MoveProps) {
  return (
    <button type="button" aria-current={current ? 'step' : undefined} title={rating ? CLASSIFICATIONS[rating].label : ''} onClick={() => onSelect(ply)}>
      <span className={styles.dot} style={rating ? { background: `var(--${rating})` } : undefined} />
      {san}
      {rating && ERROR_CLASSES.includes(rating) && (
        <span className={styles.symbol} style={{ color: `var(--${rating})` }}>
          {CLASSIFICATIONS[rating].symbol}
        </span>
      )}
    </button>
  );
});

export function MoveList({ review }: { review: Review }) {
  const { board, go } = useReview();
  const box = useRef<HTMLDivElement>(null);

  // Scroll the list only (not the page) to keep the current move in view.
  useEffect(() => {
    const list = box.current;
    // Each row is a number followed by two cells.
    const current = list?.children[Math.floor((board.ply - 1) / 2) * 3 + 1 + ((board.ply - 1) % 2)] as HTMLElement | undefined;
    if (!list || !current || board.ply < 1) return;
    const item = current.getBoundingClientRect();
    const view = list.getBoundingClientRect();
    if (item.top < view.top || item.bottom > view.bottom) list.scrollTop += item.top - view.top - view.height / 2;
  }, [board.ply]);

  const cell = (i: number) =>
    review.moves[i] ? (
      <Move key={i} ply={i + 1} san={review.moves[i].san} rating={review.rated[i]?.classification} current={board.ply === i + 1} onSelect={go} />
    ) : (
      <span key={i} />
    );

  return (
    <div className={styles.moves} ref={box}>
      {Array.from({ length: Math.ceil(review.moves.length / 2) }, (_, row) => [
        <span key={`n${row}`} className={styles.number}>
          {row + 1}.
        </span>,
        cell(row * 2),
        cell(row * 2 + 1),
      ])}
    </div>
  );
}
