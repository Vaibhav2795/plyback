'use client';

import { useState } from 'react';
import { useResizeObserver } from '@/hooks/useResizeObserver';
import { timeControlLabel } from '@/lib/chess/timeControl';
import { shortDate } from '@/lib/format';
import { RESULT_LABELS } from '@/lib/stats/records';
import type { GameRecord } from '@/types';
import styles from './Overview.module.css';

const MARGIN = { left: 52, right: 18, top: 16, bottom: 30 };

function scales(points: GameRecord[], width: number, height: number) {
  const ratings = points.map((p) => Number(p.rating));
  const low = Math.min(...ratings) - 15;
  const high = Math.max(...ratings) + 15;
  const x = (i: number) => MARGIN.left + (i / (points.length - 1)) * (width - MARGIN.left - MARGIN.right);
  const y = (value: number) => MARGIN.top + ((high - value) / (high - low)) * (height - MARGIN.top - MARGIN.bottom);
  return { low, high, x, y };
}

/** A smooth curve through the points. */
function curve(points: [number, number][]) {
  return points.slice(1).reduce((path, [x, y], i) => {
    const [previousX, previousY] = points[i];
    const middle = (previousX + x) / 2;
    return `${path} C${middle} ${previousY} ${middle} ${y} ${x} ${y}`;
  }, `M${points[0][0]} ${points[0][1]}`);
}

interface PlotProps {
  points: GameRecord[];
  width: number;
  height: number;
  hover: number | null;
}

function Axes({ points, width, height }: Omit<PlotProps, 'hover'>) {
  const { low, high, x, y } = scales(points, width, height);
  const ticks = [0, 1, 2, 3].map((i) => Math.round(low + ((high - low) * i) / 3));
  const dates = width < 520 ? 3 : 6;
  return (
    <>
      {ticks.map((value, i) => (
        <g key={i}>
          <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(value)} y2={y(value)} stroke="var(--line)" />
          <text x={MARGIN.left - 10} y={y(value) + 4} textAnchor="end" fontSize={width < 520 ? 12 : 11} fill="var(--mute)">
            {value}
          </text>
        </g>
      ))}
      {Array.from({ length: dates }, (_, k) => {
        const i = Math.round((k / (dates - 1)) * (points.length - 1));
        return (
          <text
            key={k}
            x={x(i)}
            y={height - 8}
            textAnchor={k === 0 ? 'start' : k === dates - 1 ? 'end' : 'middle'}
            fontSize={width < 520 ? 12 : 11}
            fill="var(--mute)"
          >
            {shortDate(points[i].endedAt)}
          </text>
        );
      })}
    </>
  );
}

function Tooltip({ points, width, height, hover }: PlotProps & { hover: number }) {
  const { x, y } = scales(points, width, height);
  const i = Math.max(0, Math.min(points.length - 1, Math.round(((hover - MARGIN.left) / (width - MARGIN.left - MARGIN.right)) * (points.length - 1))));
  const point = points[i];
  const boxX = Math.min(Math.max(x(i), MARGIN.left + 72), width - MARGIN.right - 72);
  return (
    <>
      <line x1={x(i)} x2={x(i)} y1={MARGIN.top} y2={height - MARGIN.bottom} stroke="var(--mute)" strokeDasharray="3 3" />
      <circle cx={x(i)} cy={y(Number(point.rating))} r="4" fill="var(--ink)" stroke="var(--card)" strokeWidth="2" />
      <rect x={boxX - 70} y={MARGIN.top} width="140" height="38" rx="6" fill="var(--card)" stroke="var(--line)" />
      <text x={boxX} y={MARGIN.top + 16} textAnchor="middle" fontSize="12.5" fontWeight="700" fill="var(--ink)">
        {point.rating} · {RESULT_LABELS[point.result]}
      </text>
      <text x={boxX} y={MARGIN.top + 31} textAnchor="middle" fontSize={width < 520 ? 12 : 11} fill="var(--mute)">
        vs {point.opponent.slice(0, 12)} · {shortDate(point.endedAt)}
      </text>
    </>
  );
}

/** Rating after each game of one speed, oldest first. Hover for details. */
export function RatingTrendChart({ points, speed }: { points: GameRecord[]; speed: string }) {
  const [ref, { width, height }] = useResizeObserver<SVGSVGElement>();
  const [hover, setHover] = useState<number | null>(null);
  const enough = points.length >= 2;
  let line = '';
  if (enough && width) {
    const { x, y } = scales(points, width, height);
    line = curve(points.map((p, i) => [x(i), y(Number(p.rating))]));
  }
  return (
    <div className={styles.figure}>
      <svg
        ref={ref}
        role="img"
        aria-label="Rating trend"
        onPointerMove={(event) => setHover(event.clientX - event.currentTarget.getBoundingClientRect().left)}
        onPointerLeave={() => setHover(null)}
      >
        {width > 0 && !enough && (
          <text x="16" y="34" fill="var(--mute)" fontSize="13">
            Not enough {timeControlLabel(speed).toLowerCase()} games in this period for a trend.
          </text>
        )}
        {line && (
          <>
            <defs>
              <linearGradient id="ratingFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--ink)" stopOpacity=".16" />
                <stop offset="1" stopColor="var(--ink)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <Axes points={points} width={width} height={height} />
            <path d={`${line} L${width - MARGIN.right} ${height - MARGIN.bottom} L${MARGIN.left} ${height - MARGIN.bottom}Z`} fill="url(#ratingFill)" />
            <path d={line} fill="none" stroke="var(--ink)" strokeWidth="1.6" />
            {hover != null && <Tooltip points={points} width={width} height={height} hover={hover} />}
          </>
        )}
      </svg>
    </div>
  );
}
