'use client';

// Loading a new player, with the progress screen's state.
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { track } from '@/lib/analytics';
import { playerErrorMessage } from '@/lib/api/http';
import { fetchPlayerInfo, GameLibrary, type LoadProgress } from '@/lib/api/playerData';
import { DEFAULT_PERIOD, SITE_NAMES } from '@/lib/constants';
import { plural } from '@/lib/format';
import { rememberPlayer } from '@/lib/savedGames';
import { notifyStorageChanged } from '@/hooks/useStoredState';
import type { Platform, PlayerProfile } from '@/types';
import { playerPath, sectionOf, useNavigate } from './navigation';
import type { LoadedPlayer, PlayerData } from './playerTypes';

export interface LoadingPlayer {
  username: string;
  platform: Platform;
  step: 'profile' | 'games' | 'stats';
  profile: PlayerProfile | null;
  gamesLabel: string;
  gameCount: number;
  percent: number;
}

export interface LoadFailure {
  where: 'home' | 'tops';
  message: string;
  /** Which request failed, so a page does not immediately retry it. */
  key: string;
}

export const playerKey = (username: string, platform: Platform) => `${platform}:${username}`;

function gamesProgress({ done, total, count }: LoadProgress) {
  if (count) return { gamesLabel: plural(count, 'game'), percent: Math.min(90, 15 + count / 8) };
  const gamesLabel = total ? `${done} of ${total} month${total > 1 ? 's' : ''}` : '';
  return { gamesLabel, percent: 15 + (total ? done / total : 1) * 75 };
}

interface Callbacks {
  current: LoadedPlayer | null;
  onStart: () => void;
  onFailureInApp: (message: string) => void;
  onSuccess: (player: LoadedPlayer, data: PlayerData) => void;
}

export function usePlayerLoader(callbacks: Callbacks) {
  const navigate = useNavigate();
  const pathname = usePathname();
  const [loading, setLoading] = useState<LoadingPlayer | null>(null);
  const [failure, setFailure] = useState<LoadFailure | null>(null);
  const controller = useRef<AbortController | null>(null);
  const latest = useRef({ callbacks, pathname });
  useEffect(() => {
    latest.current = { callbacks, pathname };
  });

  const fail = useCallback(
    (message: string, username: string, platform: Platform) => {
      const { callbacks: on, pathname: from } = latest.current;
      const key = playerKey(username, platform);
      const section = sectionOf(from);
      const differentPlayer = !!on.current && playerKey(on.current.username, on.current.platform) !== key;
      if ((section === 'app' || section === 'replay') && differentPlayer) on.onFailureInApp(message);
      else {
        setFailure({ where: section === 'tops' ? 'tops' : 'home', message, key });
        if (section !== 'tops') {
          navigate('/');
          window.scrollTo(0, 0);
        }
      }
    },
    [navigate],
  );

  const loadPlayer = useCallback(
    async (raw: string, platform: Platform) => {
      const username = raw.trim().toLowerCase();
      if (!username) return;
      track(`analyse-${platform}`);
      controller.current?.abort();
      const request = new AbortController();
      controller.current = request;
      const { signal } = request;
      setFailure(null);
      latest.current.callbacks.onStart();
      setLoading({ username, platform, step: 'profile', profile: null, gamesLabel: '', gameCount: 0, percent: 3 });
      const update = (patch: Partial<LoadingPlayer>) => !signal.aborted && setLoading((old) => old && { ...old, ...patch });
      try {
        const info = await fetchPlayerInfo(username, platform, signal);
        if (signal.aborted) return;
        update({ profile: info.profile, step: 'games', percent: 15 });
        const library = new GameLibrary(username, platform, info.archives);
        const data = await library.load(DEFAULT_PERIOD, (p) => update(gamesProgress(p)), signal);
        if (signal.aborted) return;
        update({ step: 'stats', percent: 95, gameCount: data.games.length, gamesLabel: plural(data.games.length, 'game') });
        // Let the last step paint before the page fills with stats.
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 30)));
        if (signal.aborted) return;
        rememberPlayer({ username, platform });
        notifyStorageChanged();
        latest.current.callbacks.onSuccess({ ...info, username, platform, library }, data);
        setLoading(null);
        navigate(playerPath(username, platform));
      } catch (error) {
        if (signal.aborted) return;
        setLoading(null);
        fail(playerErrorMessage(error, username, platform), username, platform);
      }
    },
    [navigate, fail],
  );

  const cancelLoad = useCallback(() => {
    controller.current?.abort();
    setLoading(null);
    // Make sure the address matches what is left on screen.
    const { callbacks: on, pathname: from } = latest.current;
    if (sectionOf(from) !== 'app') return;
    navigate(on.current ? playerPath(on.current.username, on.current.platform) : '/');
  }, [navigate]);

  const clearFailure = useCallback(() => setFailure(null), []);

  return useMemo(() => ({ loading, failure, loadPlayer, cancelLoad, clearFailure }), [loading, failure, loadPlayer, cancelLoad, clearFailure]);
}

export const siteSubtitle = (loading: LoadingPlayer) => {
  const { profile, platform } = loading;
  const details = profile && [profile.name, profile.joined ? `Joined ${new Date(profile.joined * 1000).getFullYear()}` : ''].filter(Boolean).join(' · ');
  return details || `${SITE_NAMES[platform]} player`;
};
