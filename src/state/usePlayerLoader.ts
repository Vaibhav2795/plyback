'use client';

// Opening and loading a player, with the progress screen's state.
import { usePathname } from 'next/navigation';
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { track } from '@/lib/analytics';
import { playerErrorMessage } from '@/lib/api/http';
import type { LoadProgress } from '@/lib/api/playerData';
import { SITE_NAMES } from '@/lib/constants';
import { plural } from '@/lib/format';
import { rememberPlayer } from '@/lib/savedGames';
import { notifyStorageChanged } from '@/hooks/useStoredState';
import type { Platform, PlayerProfile } from '@/types';
import { playerPath, sectionOf, useNavigate } from './navigation';
import { cachedPlayer, forgetCachedPlayer, loadCachedPlayer, type CachedPlayer } from './playerCache';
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
  message: string;
  /** Which player failed (playerKey), so their page shows it and doesn't immediately retry. */
  key: string;
}

export const playerKey = (username: string, platform: Platform) => `${platform}:${username}`;

/** A username the sites could have: letters, digits, "_" and "-", up to 30 characters. */
export const validUsername = (username: string) => /^[A-Za-z0-9_-]{2,30}$/.test(username);

function gamesProgress({ done, total, count }: LoadProgress) {
  if (count) return { gamesLabel: plural(count, 'game'), percent: Math.min(90, 15 + count / 8) };
  const gamesLabel = total ? `${done} of ${total} month${total > 1 ? 's' : ''}` : '';
  return { gamesLabel, percent: 15 + (total ? done / total : 1) * 75 };
}

const starting = (username: string, platform: Platform): LoadingPlayer => ({
  username,
  platform,
  step: 'profile',
  profile: null,
  gamesLabel: '',
  gameCount: 0,
  percent: 3,
});

interface Callbacks {
  current: LoadedPlayer | null;
  onStart: () => void;
  onSuccess: (player: LoadedPlayer, data: PlayerData) => void;
}

/**
 * Opening a player is two steps, so the address changes at once and nothing flashes:
 *   openPlayer – from a search, a chip or a link: shows the loading screen and moves to the
 *                player's address straight away. It fetches nothing.
 *   loadPlayer – from the player's page: fetches them once, through the shared cache, and shows
 *                them (or the problem, on that page).
 */
export function usePlayerLoader(callbacks: Callbacks) {
  const navigate = useNavigate();
  const pathname = usePathname();
  const [loading, setLoading] = useState<LoadingPlayer | null>(null);
  const [failure, setFailure] = useState<LoadFailure | null>(null);
  const watching = useRef<{ key: string; stop: () => void } | null>(null);
  const latest = useRef({ callbacks, pathname });
  useEffect(() => {
    latest.current = { callbacks, pathname };
  });

  const stopWatching = () => {
    watching.current?.stop();
    watching.current = null;
  };

  const loadPlayer = useCallback(async (raw: string, platform: Platform) => {
    const username = raw.trim().toLowerCase();
    if (!username) return;
    const key = playerKey(username, platform);
    // Already fetching this one (a second click, React's double effect): keep waiting for it.
    if (watching.current?.key === key) return;
    stopWatching();
    setFailure(null);
    latest.current.callbacks.onStart();
    const show = (player: CachedPlayer) => {
      rememberPlayer({ username, platform });
      notifyStorageChanged();
      latest.current.callbacks.onSuccess({ ...player.info, username, platform, library: player.library }, player.data);
      setLoading(null);
    };
    // Seen recently: shown at once, with no loading screen.
    const known = cachedPlayer(username, platform);
    if (known) return show(known);
    track(`analyse-${platform}`);
    setLoading((old) => (old && playerKey(old.username, old.platform) === key ? old : starting(username, platform)));
    const update = (patch: Partial<LoadingPlayer>) => watching.current?.key === key && setLoading((old) => old && { ...old, ...patch });
    const { promise, stopListening } = loadCachedPlayer(username, platform, (progress) =>
      update(progress.step === 'games' ? { profile: progress.profile, step: 'games', percent: 15 } : gamesProgress(progress.progress)),
    );
    watching.current = { key, stop: stopListening };
    try {
      const player = await promise;
      if (watching.current?.key !== key) return;
      update({ step: 'stats', percent: 95, gameCount: player.data.games.length, gamesLabel: plural(player.data.games.length, 'game') });
      // Let the last step paint before the page fills with stats.
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 30)));
      if (watching.current?.key !== key) return;
      stopWatching();
      show(player);
    } catch (error) {
      if (watching.current?.key !== key) return;
      stopWatching();
      setLoading(null);
      // Shown on the player's page, with a search box to try another name.
      setFailure({ message: playerErrorMessage(error, username, platform), key });
    }
  }, []);

  const openPlayer = useCallback(
    (raw: string, platform: Platform) => {
      const username = raw.trim().toLowerCase();
      if (!username) return;
      const key = playerKey(username, platform);
      const path = playerPath(username, platform);
      const { callbacks: on, pathname: from } = latest.current;
      const shown = !!on.current && playerKey(on.current.username, on.current.platform) === key;
      // Not a username either site allows: say so on their page rather than asking the site.
      if (!validUsername(username)) setFailure({ key, message: `“${username}” isn't a ${SITE_NAMES[platform]} username. Check the spelling and try again.` });
      else if (!shown && !cachedPlayer(username, platform)) {
        // The loading screen first, then the address: the page behind is never shown again.
        setFailure(null);
        setLoading((old) => (old && playerKey(old.username, old.platform) === key ? old : starting(username, platform)));
      }
      if (from === path) loadPlayer(username, platform);
      else startTransition(() => navigate(path));
    },
    [navigate, loadPlayer],
  );

  const cancelLoad = useCallback(() => {
    const was = watching.current?.key;
    stopWatching();
    setLoading(null);
    if (was) {
      const [platform, ...name] = was.split(':');
      forgetCachedPlayer(name.join(':'), platform as Platform);
    }
    // Leave the half-loaded player's page: back to the player shown before, or home.
    const { callbacks: on, pathname: from } = latest.current;
    if (sectionOf(from) !== 'app') return;
    navigate(on.current ? playerPath(on.current.username, on.current.platform) : '/');
  }, [navigate]);

  const clearFailure = useCallback(() => setFailure(null), []);

  return useMemo(
    () => ({ loading, failure, openPlayer, loadPlayer, cancelLoad, clearFailure }),
    [loading, failure, openPlayer, loadPlayer, cancelLoad, clearFailure],
  );
}

export const siteSubtitle = (loading: LoadingPlayer) => {
  const { profile, platform } = loading;
  const details = profile && [profile.name, profile.joined ? `Joined ${new Date(profile.joined * 1000).getFullYear()}` : ''].filter(Boolean).join(' · ');
  return details || `${SITE_NAMES[platform]} player`;
};
