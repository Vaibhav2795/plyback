'use client';

import { Fragment, memo, useEffect, useRef } from 'react';
import { cx } from '@/components/ui/cx';
import { ClassBadge } from '@/components/ui/Labels';
import moveTable from '@/components/ui/MoveTable.module.css';
import { CLASSIFICATIONS, ERROR_CLASSES } from '@/lib/constants';
import { bookDividerText } from '@/features/live/broadcast/parts';
import { lastBookMove } from '@/features/live/broadcast/useBroadcastGame';
import type { Classification, Review } from '@/types';
import { useReview } from './ReviewProvider';
import styles from './Layout.module.css';

interface MoveProps {
  ply: number;
  san: string;
  rating: Classification | undefined;
  current: boolean;
  onSelect: (ply: number) => void;
}

const Move = memo(function Move({ ply, san, rating, current, onSelect }: MoveProps) {
  return (
    <button
      type="button"
      className={cx(moveTable.move, rating === 'book' && moveTable.bookMove)}
      aria-current={current ? 'step' : undefined}
      title={rating ? CLASSIFICATIONS[rating].label : undefined}
      onClick={() => onSelect(ply)}
    >
      {san}
      {rating && ERROR_CLASSES.includes(rating) && <ClassBadge kind={rating} flat />}
    </button>
  );
});

/** The game's moves, as in the live viewer. Book moves are muted, with a divider once the game leaves book. */
export function MoveList({ review }: { review: Review }) {
  const { board, go } = useReview();
  const list = useRef<HTMLOListElement>(null);

  // Keeps the current move in view by scrolling the list only, never the page. Again whenever the
  // list changes height: it shares the panel's height, which follows the board column.
  useEffect(() => {
    const box = list.current;
    if (!box) return;
    const reveal = () => {
      const current = box.querySelector<HTMLElement>('[aria-current="step"]');
      if (!current) return;
      const top = current.offsetTop;
      if (top < box.scrollTop || top + current.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top - box.clientHeight / 2;
    };
    reveal();
    const resized = new ResizeObserver(reveal);
    resized.observe(box);
    return () => resized.disconnect();
  }, [board.ply]);

  const rows = Array.from({ length: Math.ceil(review.moves.length / 2) }, (_, row) => row * 2);
  const lastBook = lastBookMove(review.rated);
  const leftBook = lastBook >= 0 && !!review.rated[lastBook + 1];
  const dividerRow = leftBook ? rows.find((i) => i + 1 >= lastBook) : undefined;
  const cell = (i: number) =>
    review.moves[i] ? (
      <Move ply={i + 1} san={review.moves[i].san} rating={review.rated[i]?.classification} current={board.ply === i + 1} onSelect={go} />
    ) : (
      <span />
    );

  return (
    <ol className={cx(moveTable.list, styles.moves)} ref={list} aria-label="Moves">
      {rows.map((i) => (
        <Fragment key={i}>
          <li>
            <span className={moveTable.number}>{i / 2 + 1}.</span>
            {cell(i)}
            {cell(i + 1)}
          </li>
          {dividerRow === i && (
            <li className={moveTable.bookDivider} role="separator">
              <span>{bookDividerText({ last: lastBook, opening: null })}</span>
            </li>
          )}
        </Fragment>
      ))}
    </ol>
  );
}
