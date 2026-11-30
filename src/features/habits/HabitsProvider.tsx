'use client';

// Owns the habits run, so it carries on while you look at other tabs and pages.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { track } from '@/lib/analytics';
import { HABIT_COUNTS, STORAGE_KEYS } from '@/lib/constants';
import { analyseRecords, analysed, type PreparedGame, type RunProgress } from '@/lib/stats/habitRun';
import { toStoredReport } from '@/lib/stats/habits';
import { readStorage, removeStorage, writeStorage } from '@/lib/storage';
import { usePlayerSession } from '@/state/PlayerSession';
import type { GameRecord, StoredReport } from '@/types';

export interface HabitRun {
  key: string;
  /** "vs Opponent, Blitz" for the game most recently started. */
  current: string;
  progress: RunProgress | null;
  remaining: string;
}

function remainingText(started: number, progress: RunProgress) {
  if (progress.positions <= 30) return 'Estimating time…';
  const left = (((performance.now() - started) / progress.positions) * (progress.total - progress.positions)) / 1000;
  return left > 90 ? `About ${Math.round(left / 60)} min left` : `About ${Math.max(1, Math.round(left))} seconds left`;
}

function useHabitsValue() {
  const { player } = usePlayerSession();
  const owner = player ? `${player.platform}:${player.username}` : '';
  const [run, setRun] = useState<HabitRun | null>(null);
  const [error, setError] = useState('');
  /** Reports shown without being saved: partial ones, or when storage is full. */
  const [held, setHeld] = useState<Record<string, StoredReport>>({});
  const controller = useRef<AbortController | null>(null);
  const items = useRef<{ list: PreparedGame[]; size: number }>({ list: [], size: 0 });

  const keyFor = useCallback((count: number) => `${STORAGE_KEYS.habitPrefix}${owner}:${count}`, [owner]);
  const reportFor = useCallback((count: number) => held[keyFor(count)] ?? readStorage<StoredReport>(keyFor(count)), [held, keyFor]);

  const cancel = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setRun(null);
  }, []);

  // A different player gets a clean slate.
  const [seenOwner, setSeenOwner] = useState(owner);
  if (seenOwner !== owner) {
    setSeenOwner(owner);
    setRun(null);
    setHeld({});
    setError('');
  }
  useEffect(() => () => controller.current?.abort(), [owner]);

  const start = useCallback(
    async (list: GameRecord[], count: number) => {
      const key = keyFor(count);
      const request = new AbortController();
      controller.current = request;
      const { signal } = request;
      const update = (patch: Partial<HabitRun>) => !signal.aborted && setRun((old) => old && { ...old, ...patch });
      track('habits-report');
      setError('');
      setHeld((old) => Object.fromEntries(Object.entries(old).filter(([k]) => k !== key)));
      items.current = { list: [], size: list.length };
      setRun({ key, current: '', progress: null, remaining: 'Estimating time…' });
      const started = performance.now();
      let positions = 0;
      try {
        const done = await analyseRecords(list, {
          signal,
          onItems: (all) => (items.current.list = all),
          onStart: (g) => update({ current: `vs ${g.record.opponent}, ${g.timeClass[0].toUpperCase()}${g.timeClass.slice(1)}` }),
          onProgress: (progress) => {
            positions = progress.positions;
            update({ progress, remaining: remainingText(started, progress) });
          },
        });
        if (signal.aborted) return;
        if (positions > 200) writeStorage(STORAGE_KEYS.habitSpeed, (performance.now() - started) / positions);
        const report = toStoredReport(done);
        setHeld((old) => ({ ...old, [key]: report }));
        writeStorage(key, report);
        setRun(null);
      } catch (problem) {
        if (signal.aborted) return;
        setRun(null);
        setError(`Analysis stopped: ${problem instanceof Error ? problem.message : String(problem)}`);
      }
    },
    [keyFor],
  );

  const showSoFar = useCallback(() => {
    if (!run) return;
    const report = toStoredReport(analysed(items.current.list), items.current.size);
    const { key } = run;
    cancel();
    setHeld((old) => ({ ...old, [key]: report }));
  }, [run, cancel]);

  const rerun = useCallback(
    (list: GameRecord[], count: number) => {
      // Drop the kept report first, so cancelling a re-run returns to the start screen.
      removeStorage(keyFor(count));
      start(list, count);
    },
    [keyFor, start],
  );

  const [chosen, setChosen] = useState<number | null>(null);
  const count = chosen ?? readStorage<number>(STORAGE_KEYS.habitCount) ?? HABIT_COUNTS[0];
  const setCount = useCallback((next: number) => {
    setChosen(next);
    writeStorage(STORAGE_KEYS.habitCount, next);
  }, []);

  return useMemo(
    () => ({ run, error, count, setCount, reportFor, start, rerun, cancel, showSoFar }),
    [run, error, count, setCount, reportFor, start, rerun, cancel, showSoFar],
  );
}

const Context = createContext<ReturnType<typeof useHabitsValue> | null>(null);
export const useHabits = () => useContext(Context) as ReturnType<typeof useHabitsValue>;

export function HabitsProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useHabitsValue()}>{children}</Context.Provider>;
}
