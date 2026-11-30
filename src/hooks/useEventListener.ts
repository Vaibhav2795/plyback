'use client';

import { useEffect, useRef } from 'react';

/** Listens on window (or document, for events that only fire there) while mounted. */
export function useEventListener<K extends keyof DocumentEventMap>(type: K, handler: (event: DocumentEventMap[K]) => void, options?: AddEventListenerOptions) {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  const passive = options?.passive;
  useEffect(() => {
    const listener = (event: DocumentEventMap[K]) => latest.current(event);
    document.addEventListener(type, listener, { passive });
    return () => document.removeEventListener(type, listener);
  }, [type, passive]);
}
