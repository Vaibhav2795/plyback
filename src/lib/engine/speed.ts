// How fast the engine runs on this device, for "about 2 min" estimates before a deeper analysis.
import { STORAGE_KEYS } from '@/lib/constants';
import { readStorage, writeStorage } from '@/lib/storage';

interface Speed {
  depth: number;
  /** Average milliseconds per position at that depth. */
  ms: number;
}

/** Each extra ply of depth costs roughly this much more time. */
const GROWTH = 1.45;
/** A typical phone or laptop, until this device has been measured. */
const FALLBACK: Speed = { depth: 12, ms: 90 };

/** Remembers a measured speed. Very short runs are ignored as unreliable. */
export function recordSpeed(depth: number, positions: number, elapsedMs: number) {
  if (positions < 10 || elapsedMs <= 0) return;
  writeStorage(STORAGE_KEYS.engineSpeed, { depth, ms: elapsedMs / positions });
}

/** Estimated seconds to analyse `positions` positions at `depth`. */
export function estimateSeconds(positions: number, depth: number, speed: Speed | null = readStorage<Speed>(STORAGE_KEYS.engineSpeed)): number {
  const base = speed && speed.ms > 0 && speed.depth > 0 ? speed : FALLBACK;
  return (positions * base.ms * GROWTH ** (depth - base.depth)) / 1000;
}

/** "under a minute", "about 3 min", "about 1 h 10 min". */
export function formatEstimate(seconds: number): string {
  if (seconds < 60) return 'under a minute';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `about ${minutes} min`;
  return `about ${Math.floor(minutes / 60)} h ${minutes % 60 ? `${minutes % 60} min` : ''}`.trim();
}
