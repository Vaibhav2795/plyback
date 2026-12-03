'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef } from 'react';
import type { Platform } from '@/types';

export const playerPath = (username: string, platform: Platform) => `${platform === 'lichess' ? '/lichess/' : '/player/'}${encodeURIComponent(username)}`;

export type Section = 'home' | 'tops' | 'live' | 'compare' | 'app' | 'replay';

export function sectionOf(pathname: string): Section {
  if (pathname === '/top-players') return 'tops';
  if (pathname === '/compare') return 'compare';
  if (pathname === '/live' || pathname.startsWith('/live/')) return 'live';
  // /replay is the older address of an open game; /r/… is its shareable one.
  if (pathname === '/replay' || pathname.startsWith('/r/')) return 'replay';
  return /^\/(player|lichess)\//.test(pathname) ? 'app' : 'home';
}

/** Navigates within the app. GoatCounterTracker counts the page view. */
export function useNavigate() {
  const router = useRouter();
  const pathname = usePathname();
  const current = useRef(pathname);
  useEffect(() => {
    current.current = pathname;
  }, [pathname]);
  return useCallback(
    (path: string) => {
      if (path === current.current) return;
      current.current = path.split('?')[0];
      router.push(path, { scroll: false });
    },
    [router],
  );
}
