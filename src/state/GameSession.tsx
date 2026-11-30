'use client';

// Which game is open on the replay screen, and which main tab is showing.
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { capitalize, longDate } from '@/lib/format';
import type { GameRecord } from '@/types';
import { isReviewAddress, reviewTarget, reviewUrl } from '@/lib/share/reviewLinks';
import { playerPath, sectionOf, useNavigate } from './navigation';
import type { LoadedPlayer } from './playerTypes';

export type MainTab = 'stats' | 'games' | 'habits' | 'tree' | 'review';
export type PanelTab = 'analysis' | 'review' | 'details' | 'explore';
export type GameSource = 'tops' | 'compare' | 'saved' | 'import';

export interface Guest {
  from: GameSource;
  title: string;
  subtitle: string;
}

export interface OpenOptions {
  ply?: number;
  panel?: PanelTab;
  /** Accept saved results from this depth upwards. */
  minDepth?: number;
  /** Quiz the move at this ply once analysis is ready (habit examples). */
  challengeAt?: number;
}

export interface OpenGame extends OpenOptions {
  /** Changes each time a game is opened, even the same one again. */
  id: number;
  record: GameRecord;
  guest: Guest | null;
}

interface GameSession {
  open: OpenGame | null;
  tab: MainTab;
  selectTab: (tab: MainTab) => void;
  openGame: (record: GameRecord, options?: OpenOptions) => void;
  openStandalone: (record: GameRecord, from: GameSource, subtitle?: string, options?: OpenOptions) => void;
  closeGame: () => void;
  /** The "← Back" link above a borrowed game. */
  goBack: () => void;
}

const Context = createContext<GameSession | null>(null);
export const useGameSession = () => useContext(Context) as GameSession;

/** The saved review open on /replay, so reloading that page reopens it. */
const OPEN_SAVED_KEY = 'cr:open-saved';

export function rememberOpenSaved(url: string | null) {
  try {
    if (url) sessionStorage.setItem(OPEN_SAVED_KEY, url);
    else sessionStorage.removeItem(OPEN_SAVED_KEY);
  } catch {
    // Without storage, a reload simply returns to the home page.
  }
}

export function openSavedUrl() {
  try {
    return sessionStorage.getItem(OPEN_SAVED_KEY);
  } catch {
    return null;
  }
}

const defaultSubtitle = (record: GameRecord) => [capitalize(record.timeClass), longDate(record.endedAt)].filter(Boolean).join(' · ');

function useGameState() {
  const [open, setOpen] = useState<OpenGame | null>(null);
  const [tab, setTab] = useState<MainTab>('stats');
  const previousTab = useRef<MainTab>('stats');
  const nextId = useRef(1);
  const selectTab = useCallback((next: MainTab) => {
    setTab((current) => {
      if (next === 'review' && current !== 'review') previousTab.current = current;
      return next;
    });
  }, []);
  const show = useCallback(
    (record: GameRecord, guest: Guest | null, options: OpenOptions) => {
      setOpen({ ...options, id: nextId.current++, record, guest });
      selectTab('review');
      window.scrollTo({ top: 0 });
    },
    [selectTab],
  );
  const reset = useCallback(() => {
    setOpen(null);
    setTab('stats');
  }, []);
  return { open, setOpen, tab, previousTab, selectTab, show, reset };
}

export type GameState = ReturnType<typeof useGameState>;
export { useGameState };

/** `player` is read for where "close" and "back" should lead. */
export function GameSessionProvider({ state, player, children }: { state: GameState; player: LoadedPlayer | null; children: ReactNode }) {
  const navigate = useNavigate();
  const router = useRouter();
  const pathname = usePathname();
  const { open, setOpen, tab, previousTab, selectTab, show } = state;
  const latest = useRef({ open, tab, player, pathname });
  useEffect(() => {
    latest.current = { open, tab, player, pathname };
  });

  const home = useCallback(() => (latest.current.player ? playerPath(latest.current.player.username, latest.current.player.platform) : '/'), []);

  /**
   * Puts the review's own address in the address bar. Opening it from elsewhere is one new
   * history entry (Back returns); already on its address, or on the older /replay, it replaces.
   */
  const showAddress = useCallback(
    (record: GameRecord, ply = 0) => {
      // No review link for this game (reviewTarget explains why in development): leave the address alone.
      if (!reviewTarget(record)) return;
      const url = reviewUrl(record, ply);
      const { pathname: here } = latest.current;
      if (isReviewAddress(record, here, location.search, { ignoreSide: true })) {
        if (`${location.pathname}${location.search}` !== url) window.history.replaceState(window.history.state, '', url);
      } else if (here === '/replay') router.replace(url, { scroll: false });
      else navigate(url);
    },
    [navigate, router],
  );

  const openGame = useCallback(
    (record: GameRecord, options: OpenOptions = {}) => {
      show(record, null, options);
      showAddress(record, options.ply);
    },
    [show, showAddress],
  );

  const openStandalone = useCallback(
    (record: GameRecord, from: GameSource, subtitle?: string, options: OpenOptions = {}) => {
      const { source } = record;
      rememberOpenSaved(from === 'saved' ? record.url : null);
      show(record, { from, title: `${source.white.username} vs ${source.black.username}`, subtitle: subtitle || defaultSubtitle(record) }, options);
      showAddress(record, options.ply);
    },
    [show, showAddress],
  );

  const leaveTo = useCallback(
    (from: GameSource | undefined) => {
      if (from === 'tops') navigate('/top-players');
      else if (from === 'compare') navigate('/compare');
      else if (from === 'saved' || !latest.current.player) navigate('/');
      else navigate(home());
    },
    [navigate, home],
  );

  const closeGame = useCallback(() => {
    const { open: game, tab: current, player: loaded } = latest.current;
    setOpen(null);
    if (current !== 'review') return navigate(home());
    selectTab(loaded ? previousTab.current : 'stats');
    leaveTo(game?.guest?.from);
  }, [setOpen, selectTab, previousTab, navigate, home, leaveTo]);

  const goBack = useCallback(() => {
    const { open: game, player: loaded } = latest.current;
    const from = game?.guest?.from;
    if (from === 'tops') return navigate('/top-players');
    if (from === 'compare') return navigate('/compare');
    if (!loaded || from === 'saved') return navigate('/');
    // Back to the player's games, keeping the borrowed game open on its tab.
    setOpen((old) => old && { ...old, guest: null });
    selectTab('games');
    navigate(home());
  }, [setOpen, selectTab, navigate, home]);

  /** Tabs that are not the replay live at the player's address; the replay at the review's. */
  const selectTabRouted = useCallback(
    (next: MainTab) => {
      selectTab(next);
      const { open: game, player: loaded, pathname: here } = latest.current;
      if (next === 'review' && game) showAddress(game.record);
      else if (next !== 'review' && sectionOf(here) === 'replay' && here !== '/replay' && loaded) navigate(playerPath(loaded.username, loaded.platform));
    },
    [selectTab, showAddress, navigate],
  );

  // Back and Forward: the player's address shows a player tab, the review's address the replay.
  useEffect(() => {
    const game = latest.current.open;
    if (sectionOf(pathname) === 'app' && latest.current.tab === 'review') selectTab(previousTab.current === 'review' ? 'games' : previousTab.current);
    else if (
      pathname.startsWith('/r/') &&
      game &&
      latest.current.tab !== 'review' &&
      isReviewAddress(game.record, pathname, location.search, { ignoreSide: true })
    )
      selectTab('review');
  }, [pathname, selectTab, previousTab]);

  const value = useMemo(
    () => ({ open, tab, selectTab: selectTabRouted, openGame, openStandalone, closeGame, goBack }),
    [open, tab, selectTabRouted, openGame, openStandalone, closeGame, goBack],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
