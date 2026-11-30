'use client';

import { useResizeObserver } from '@/hooks/useResizeObserver';
import { timeSpent } from '@/lib/chess/clock';
import { moveNumber } from '@/lib/chess/moves';
import type { Review } from '@/types';
import styles from './Details.module.css';

/** Seconds per move: White's bars point up, Black's down. */
export function TimeChart({ review, ply }: { review: Review; ply: number }) {
  const [ref, { width, height }] = useResizeObserver<SVGSVGElement>();
  const spent = review.moves.map((_, i) => timeSpent(review, i));
  const longest = Math.max(1, ...spent.filter((v): v is number => v != null));
  const barWidth = width / Math.ceil(review.moves.length / 2);
  const middle = height / 2;
  return (
    <div className={styles.chart}>
      <svg ref={ref}>
        {width > 0 && (
          <>
            <line x1="0" x2={width} y1={middle} y2={middle} stroke="var(--line)" />
            {spent.map((seconds, i) => {
              if (seconds == null) return null;
              const barHeight = (seconds / longest) * (middle - 14);
              const colour = i === ply - 1 ? 'var(--acc)' : i % 2 ? '#5b616a' : '#c9ced4';
              return (
                <rect
                  key={i}
                  x={Math.floor(i / 2) * barWidth + 1}
                  y={i % 2 ? middle : middle - barHeight}
                  width={Math.max(1, barWidth - 2)}
                  height={Math.max(1, barHeight)}
                  fill={colour}
                  rx="1"
                >
                  <title>{`${moveNumber(i)} ${review.moves[i].san}: ${seconds.toFixed(1)}s`}</title>
                </rect>
              );
            })}
            <text x={width - 4} y="12" textAnchor="end" fontSize={width < 520 ? 12 : 11} fill="var(--mute)">
              max {longest.toFixed(0)}s
            </text>
          </>
        )}
      </svg>
    </div>
  );
}
