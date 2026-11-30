'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { readStorage, removeStorage, writeStorage } from '@/lib/storage';

const listeners = new Set<() => void>();
let version = 0;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const raw = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
/** Tells readers that localStorage changed outside a setter. */
export const notifyStorageChanged = () => {
  version++;
  listeners.forEach((listener) => listener());
};

/** Changes whenever stored data does, for things derived from it. */
export const useStorageVersion = () =>
  useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );

/** A localStorage value as React state. Server rendering sees `fallback`. */
export function useStoredState<T>(key: string, fallback: T) {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => raw(key),
    () => null,
  );
  const value = snapshot === null ? fallback : (readStorage<T>(key) ?? fallback);
  const setValue = useCallback(
    (next: T | null) => {
      if (next === null) removeStorage(key);
      else writeStorage(key, next);
      notifyStorageChanged();
    },
    [key],
  );
  return [value, setValue] as const;
}

/** False on the server and during hydration, true afterwards. */
export const useIsClient = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
