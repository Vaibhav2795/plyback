'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { countingAllowed, pagePath, trackPageview } from '@/lib/analytics';

// Next sets document.title just after navigating: within a tick for fixed titles, a little later
// for per-player titles (which are briefly empty). Wait for a fresh one, but not for long.
const TITLE_POLL_MS = 50;
const TITLE_WAIT_MS = 600;

/**
 * Counts every page view with its title, including in-app navigation (count.js alone counts only
 * the first load). Rendered once in the root layout, inside <Suspense> because it reads the search params.
 */
export function GoatCounterTracker() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  // The last path counted, so a re-run of the effect (Strict Mode, re-renders) never counts twice.
  const counted = useRef<string | null>(null);
  // The title of the page counted before, to tell when Next has set the new one.
  const lastTitle = useRef<string | null>(null);

  useEffect(() => {
    if (!countingAllowed()) return;
    const path = pagePath(pathname, search);
    if (counted.current === path) return;
    const started = Date.now();
    // Not cancelled on cleanup: a quick next navigation must not lose this count.
    const attempt = () => {
      if (counted.current === path) return;
      const title = document.title.trim();
      const stillHere = window.location.pathname === pathname;
      const fresh = !!title && (title !== lastTitle.current || lastTitle.current === null);
      if (stillHere && !fresh && Date.now() - started < TITLE_WAIT_MS) {
        setTimeout(attempt, TITLE_POLL_MS);
        return;
      }
      counted.current = path;
      // Once the user has moved on, the document title belongs to the next page.
      const sent = stillHere ? title : '';
      lastTitle.current = sent || null;
      trackPageview(path, sent);
    };
    setTimeout(attempt, 0);
  }, [pathname, search]);
  return null;
}
