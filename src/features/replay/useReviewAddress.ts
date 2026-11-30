'use client';

import { useEffect } from 'react';
import { showToast } from '@/features/shell/undoStore';
import { track } from '@/lib/analytics';
import { isReviewAddress, reviewTarget, reviewUrl } from '@/lib/share/reviewLinks';
import { SITE_URL } from '@/lib/site';
import type { OpenGame } from '@/state/GameSession';

const SETTLE_MS = 300;

/**
 * Keeps ?m={ply} in the address bar in step with the board, so copying the address shares this
 * exact move. It replaces the current history entry (stepping adds none); ?m goes at the start.
 */
export function useMoveInAddress(open: OpenGame | null, ply: number) {
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      if (!isReviewAddress(open.record, location.pathname, location.search)) return;
      const url = reviewUrl(open.record, ply);
      if (`${location.pathname}${location.search}` !== url) window.history.replaceState(window.history.state, '', url);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [open, ply]);
}

/** Copies this review's address at the current move, on the canonical domain. */
export async function copyReviewLink(open: OpenGame, ply: number) {
  if (!reviewTarget(open.record)) {
    track('review-link-invalid');
    showToast({ message: "This game can't be shared as a link.", duration: 3000 });
    return;
  }
  const link = `${SITE_URL}${reviewUrl(open.record, ply)}`;
  try {
    await navigator.clipboard.writeText(link);
    showToast({ message: 'Link copied ✓', duration: 2000 });
  } catch {
    showToast({ message: "Couldn't copy the link. Copy it from the address bar instead.", duration: 4000 });
  }
}
