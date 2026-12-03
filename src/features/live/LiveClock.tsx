'use client';

import { cx } from '@/components/ui/cx';
import { useNow } from './liveStore';
import styles from './Live.module.css';

/** "0:07", "2:30", "1:52:10": whole seconds, since live clocks tick once a second. */
export function clockLabel(seconds: number): string {
  const whole = Math.floor(seconds);
  const s = String(whole % 60).padStart(2, '0');
  const minutes = Math.floor(whole / 60);
  return minutes >= 60 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${s}` : `${minutes}:${s}`;
}

/** Seconds left: a running clock counts down from when it was read. */
export function secondsLeft(ms: number, clockAt: number | null, running: boolean, now: number): number {
  return Math.max(0, running && clockAt != null ? ms - Math.max(0, now - clockAt) : ms) / 1000;
}

function ClockText({ seconds, running, className }: { seconds: number; running: boolean; className?: string }) {
  return <span className={cx(styles.clock, running && styles.running, running && seconds < 20 && styles.low, className)}>{clockLabel(seconds)}</span>;
}

/** Only a running clock re-renders, once a second. */
function RunningClock({ ms, clockAt, className }: { ms: number; clockAt: number | null; className?: string }) {
  return <ClockText seconds={secondsLeft(ms, clockAt, true, useNow())} running className={className} />;
}

/** A player's clock. `running`: it is their move and the game is on. */
export function LiveClock({ ms, clockAt, running, className }: { ms: number | null; clockAt: number | null; running: boolean; className?: string }) {
  if (ms == null) return null;
  return running && clockAt != null ? (
    <RunningClock ms={ms} clockAt={clockAt} className={className} />
  ) : (
    <ClockText seconds={ms / 1000} running={running} className={className} />
  );
}
