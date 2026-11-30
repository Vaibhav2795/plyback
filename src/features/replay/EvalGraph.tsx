'use client';

import { useState, type PointerEvent } from 'react';
import { useResizeObserver } from '@/hooks/useResizeObserver';
import { formatEval, winPercent } from '@/lib/analysis/winPercent';
import { moveNumber } from '@/lib/chess/moves';
import type { Review } from '@/types';
import { useReview } from './ReviewProvider';
import styles from './Below.module.css';

interface Size {
  width: number;
  height: number;
}

function HoverLabel({ review, ply, x, size }: { review: Review; ply: number; x: number; size: Size }) {
  const label = ply ? `${moveNumber(ply - 1)} ${review.moves[ply - 1].san}  ${formatEval(review.evals[ply])}` : 'Start';
  const textX = Math.min(Math.max(x, 60), size.width - 60);
  return (
    <>
      <line x1={x} x2={x} y1="0" y2={size.height} stroke="#888" />
      <rect x={textX - 58} y="4" width="116" height="20" rx="5" fill="#111" opacity=".85" />
      <text x={textX} y="18" textAnchor="middle" fontSize={size.width < 520 ? 12 : 11} fontWeight="700" fill="#fff" style={{ whiteSpace: 'pre' }}>
        {label}
      </text>
    </>
  );
}

/** White's winning chances over the game; click to jump. */
/** The selected move's marker on the graph. */
const CURRENT = '#6366f1';

export function EvalGraph({ review }: { review: Review }) {
  const { board, go, setPanel } = useReview();
  const [ref, { width, height }] = useResizeObserver<SVGSVGElement>();
  const [hover, setHover] = useState<number | null>(null);
  const plies = Math.max(1, review.fens.length - 1);
  const x = (i: number) => (i / plies) * width;
  const y = (cp: number) => height - (winPercent(cp) / 100) * height;
  const plyAt = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(review.fens.length - 1, Math.round(((event.clientX - box.left) / box.width) * (review.fens.length - 1))));
  };
  const { evals } = review;
  const area = evals.length
    ? `M0 ${height} ${evals.map((e, i) => `L${x(i).toFixed(1)} ${y(e.cp).toFixed(1)}`).join(' ')} L${x(evals.length - 1)} ${height}Z`
    : '';

  return (
    <div className={styles.graph}>
      <svg
        ref={ref}
        role="img"
        aria-label="Evaluation graph"
        onClick={(event) => {
          go(plyAt(event as unknown as PointerEvent<SVGSVGElement>));
          if (board.panel !== 'analysis') setPanel('analysis');
        }}
        onPointerMove={(event) => setHover(plyAt(event))}
        onPointerLeave={() => setHover(null)}
      >
        {width > 0 && (
          <>
            <rect width={width} height={height} fill="#403d39" />
            {area && <path d={area} fill="#f3f3f3" />}
            <line x1="0" x2={width} y1={height / 2} y2={height / 2} stroke="#999" strokeDasharray="3 3" opacity=".6" />
            {/* The current move, in indigo (the logo's colour): it shows on both White's light area and
                Black's dark one, in either theme, and never looks like an error dot. */}
            <line x1={x(board.ply)} x2={x(board.ply)} y1="0" y2={height} stroke={CURRENT} strokeWidth="2" />
            {review.rated.map((move, i) =>
              move.classification === 'mistake' || move.classification === 'blunder' ? (
                <circle key={i} cx={x(i + 1)} cy={y(evals[i + 1].cp)} r="4.5" fill={`var(--${move.classification})`} stroke="#fff" strokeWidth="1.5" />
              ) : null,
            )}
            {evals[board.ply] && <circle cx={x(board.ply)} cy={y(evals[board.ply].cp)} r="5" fill={CURRENT} stroke="#fff" strokeWidth="1.5" />}
            {hover != null && evals[hover] && <HoverLabel review={review} ply={hover} x={x(hover)} size={{ width, height }} />}
          </>
        )}
      </svg>
    </div>
  );
}
