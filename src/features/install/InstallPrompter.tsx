'use client';

// Opens the install drawer by itself after something useful happened, when nothing else is in the way.
import { useEffect, useRef } from 'react';
import { anyOverlayOpen } from '@/components/ui/overlays';
import { useReview } from '@/features/replay/ReviewProvider';
import { usePlayerSession } from '@/state/PlayerSession';
import { allowedToShow, countVisit, showAutomatically, worthShowing } from './installStore';

const DELAY_MS = 3000;
const RETRY_MS = 1000;
/** How long to wait for the browser's install prompt before giving up. */
const PROMPT_WAIT_TRIES = 20;

const isTyping = () => {
  const active = document.activeElement;
  return !!active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || (active as HTMLElement).isContentEditable);
};

export function InstallPrompter() {
  const { player, loading } = usePlayerSession();
  const { review } = useReview();
  const blocked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    blocked.current = !!loading;
  });

  const trigger = () => {
    if (timer.current || !allowedToShow()) return;
    let waitedForPrompt = 0;
    const attempt = () => {
      timer.current = null;
      if (!allowedToShow()) return;
      if (!worthShowing()) {
        if (++waitedForPrompt <= PROMPT_WAIT_TRIES) timer.current = setTimeout(attempt, RETRY_MS);
        return;
      }
      if (blocked.current || anyOverlayOpen() || isTyping()) {
        timer.current = setTimeout(attempt, RETRY_MS);
        return;
      }
      showAutomatically();
    };
    timer.current = setTimeout(attempt, DELAY_MS);
  };
  const triggerRef = useRef(trigger);
  useEffect(() => {
    triggerRef.current = trigger;
  });

  // c) a second visit
  useEffect(() => {
    if (countVisit() >= 2) triggerRef.current();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);
  // a) a player's overview finished loading
  useEffect(() => {
    if (player) triggerRef.current();
  }, [player]);
  // b) a game finished analysing
  const analysed = !!review?.done;
  useEffect(() => {
    if (analysed) triggerRef.current();
  }, [analysed]);
  return null;
}
