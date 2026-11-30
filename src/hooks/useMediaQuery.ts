'use client';

import { useCallback, useSyncExternalStore } from 'react';

const supported = () => typeof matchMedia === 'function';

/** Whether a CSS media query matches; false during server rendering and where unsupported. */
export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!supported()) return () => {};
      const list = matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => supported() && matchMedia(query).matches,
    () => false,
  );
}
