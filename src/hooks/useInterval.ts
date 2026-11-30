'use client';

import { useEffect, useRef } from 'react';

/** Calls `tick` every `delay` ms; pass null to pause. */
export function useInterval(tick: () => void, delay: number | null) {
  const latest = useRef(tick);
  useEffect(() => {
    latest.current = tick;
  });
  useEffect(() => {
    if (delay == null) return;
    const timer = setInterval(() => latest.current(), delay);
    return () => clearInterval(timer);
  }, [delay]);
}
