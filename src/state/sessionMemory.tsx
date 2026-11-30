'use client';

// View state that should survive moving between pages without reloading, such as the
// selected leaderboard player. It lives in memory only.
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

type Memory = Map<string, { version: unknown; value: unknown }>;
const MemoryContext = createContext<Memory | null>(null);

export function SessionMemoryProvider({ children }: { children: ReactNode }) {
  const [memory] = useState<Memory>(() => new Map());
  return <MemoryContext.Provider value={memory}>{children}</MemoryContext.Provider>;
}

/**
 * Like useState, but remembered under `key`. When `version` changes (for example a new
 * set of games) the value starts again from `initial`. Use one component per key.
 */
export function useSessionState<T>(key: string, initial: T, version: unknown = null) {
  const memory = useContext(MemoryContext) as Memory;
  const read = () => {
    const entry = memory.get(key);
    return entry && entry.version === version ? (entry.value as T) : initial;
  };
  const [state, setState] = useState(() => ({ version, value: read() }));
  const value = state.version === version ? state.value : read();

  const set = useCallback(
    (next: T | ((old: T) => T)) => {
      setState((old) => {
        const entry = memory.get(key);
        const current = entry && entry.version === version ? (entry.value as T) : old.version === version ? old.value : initial;
        const resolved = typeof next === 'function' ? (next as (o: T) => T)(current) : next;
        memory.set(key, { version, value: resolved });
        return { version, value: resolved };
      });
    },
    // `initial` is only a fallback, so a new object each render must not reset the setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [memory, key, version],
  );
  return [value, set] as const;
}

/** The raw store, for caches that are not rendered directly. */
export function useSessionCache<T>(key: string, create: () => T): T {
  const memory = useContext(MemoryContext) as Memory;
  if (!memory.has(key)) memory.set(key, { version: null, value: create() });
  return memory.get(key)!.value as T;
}
