'use client';

// The loaded player, their games for the chosen period, and the search form.
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_PERIOD, PERIODS, STORAGE_KEYS } from '@/lib/constants';
import { describeError } from '@/lib/api/http';
import type { LoadProgress } from '@/lib/api/playerData';
import { writeStorage } from '@/lib/storage';
import { plural } from '@/lib/format';
import type { Period, Platform } from '@/types';
import type { LoadedPlayer, PlayerData } from './playerTypes';
import { usePlayerLoader, type LoadingPlayer, type LoadFailure } from './usePlayerLoader';

interface PeriodLoading {
  message: string;
  percent: number;
}

interface PlayerSession {
  player: LoadedPlayer | null;
  data: PlayerData;
  period: Period;
  periodLoading: PeriodLoading | null;
  /** A note or problem shown above the profile. */
  status: { message: string; error: boolean };
  loading: LoadingPlayer | null;
  failure: LoadFailure | null;
  search: { username: string; platform: Platform };
  setSearch: (next: Partial<{ username: string; platform: Platform }>) => void;
  /** From a search, a chip or a link: the loading screen and the player's address, at once. */
  openPlayer: (username: string, platform: Platform) => void;
  /** From the player's page: fetch them (once, through the shared cache) and show them. */
  loadPlayer: (username: string, platform: Platform) => void;
  cancelLoad: () => void;
  clearFailure: () => void;
  setPeriod: (period: Period) => void;
}

const Context = createContext<PlayerSession | null>(null);
const NO_STATUS = { message: '', error: false };
const notice = (message: string) => ({ message, error: false });
const problem = (message: string) => ({ message, error: true });
const NO_DATA: PlayerData = { games: [], previous: [], notice: '' };

export const usePlayerSession = () => useContext(Context) as PlayerSession;

function periodProgress(period: Period, { done, total, count }: LoadProgress): PeriodLoading {
  const label = `Loading ${PERIODS[period].label}`;
  if (count) return { message: `${label} · ${plural(count, 'game')}`, percent: 60 };
  if (!total) return { message: `${label}…`, percent: 100 };
  return { message: `${label} · month ${Math.min(done + 1, total)} of ${total}`, percent: 8 + (done / total) * 92 };
}

/** `onLoaded` runs after a new player is shown, so other state can reset. */
export function PlayerSessionProvider({ children, onLoaded }: { children: ReactNode; onLoaded: (player: LoadedPlayer) => void }) {
  const [player, setPlayer] = useState<LoadedPlayer | null>(null);
  const [data, setData] = useState<PlayerData>(NO_DATA);
  const [period, setPeriodValue] = useState<Period>(DEFAULT_PERIOD);
  const [periodLoading, setPeriodLoading] = useState<PeriodLoading | null>(null);
  const [status, setStatus] = useState(NO_STATUS);
  const [search, setSearchValue] = useState<{ username: string; platform: Platform }>({ username: '', platform: 'chesscom' });
  const latestPeriodRequest = useRef(0);

  const setSearch = useCallback((next: Partial<{ username: string; platform: Platform }>) => setSearchValue((old) => ({ ...old, ...next })), []);

  const loader = usePlayerLoader({
    current: player,
    onStart: () => setStatus(NO_STATUS),
    onSuccess: (next, games) => {
      latestPeriodRequest.current++;
      setPlayer(next);
      setData(games);
      setPeriodValue(DEFAULT_PERIOD);
      setPeriodLoading(null);
      setStatus(notice(games.notice));
      setSearchValue({ username: next.username, platform: next.platform });
      onLoaded(next);
    },
  });

  const setPeriod = useCallback(
    async (next: Period) => {
      if (next === period || !player) return;
      const request = ++latestPeriodRequest.current;
      const fresh = () => request === latestPeriodRequest.current;
      setPeriodValue(next);
      writeStorage(STORAGE_KEYS.period, next);
      setStatus(NO_STATUS);
      setPeriodLoading({ message: `Loading ${PERIODS[next].label}…`, percent: 8 });
      try {
        const games = await player.library.load(next, (p) => fresh() && setPeriodLoading(periodProgress(next, p)));
        if (!fresh()) return;
        setData(games);
        setStatus(notice(games.notice));
      } catch (error) {
        if (fresh()) setStatus(problem(`Couldn't download games (${describeError(error)}). Try again.`));
      }
      if (fresh()) setPeriodLoading(null);
    },
    [period, player],
  );

  const value = useMemo<PlayerSession>(
    () => ({ player, data, period, periodLoading, status, search, setSearch, setPeriod, ...loader }),
    [player, data, period, periodLoading, status, search, setSearch, setPeriod, loader],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
