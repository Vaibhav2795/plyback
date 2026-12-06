'use client';

// Opens the install drawer by itself once someone has finished something (closed a reviewed game) or
// comes back for another visit, never over a page they have just opened.
import { useEffect, useRef } from 'react';
import { anyOverlayOpen } from '@/components/ui/overlays';
import { useReview } from '@/features/replay/ReviewProvider';
import { useGameSession } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import { allowedToShow, countVisit, showAutomatically, worthShowing } from './installStore';

const DELAY_MS = 3000;
/** On a return visit: time to look around first. */
const RETURN_VISIT_DELAY_MS = 30_000;
const RETRY_MS = 1000;
/** How long to wait for the browser's install prompt before giving up. */
const PROMPT_WAIT_TRIES = 20;

const isTyping = () => {
  const active = document.activeElement;
  return !!active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || (active as HTMLElement).isContentEditable);
};

export function InstallPrompter() {
  const { loading } = usePlayerSession();
  const { review } = useReview();
  const { open } = useGameSession();
  const blocked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    blocked.current = !!loading;
  });

  const trigger = (delay = DELAY_MS) => {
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
    timer.current = setTimeout(attempt, delay);
  };
  const triggerRef = useRef(trigger);
  useEffect(() => {
    triggerRef.current = trigger;
  });

  // a) a return visit, after half a minute of looking around
  useEffect(() => {
    if (countVisit() >= 2) triggerRef.current(RETURN_VISIT_DELAY_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);
  // b) a game was reviewed to the end and then closed: done with it, back to browsing.
  // (Not when the analysis finishes: the Summary opens then, and the game is still being read.)
  const analysed = useRef(false);
  const done = !!review?.done;
  useEffect(() => {
    if (done) analysed.current = true;
  }, [done]);
  const gameOpen = !!open;
  useEffect(() => {
    if (gameOpen) return;
    if (analysed.current) triggerRef.current();
    analysed.current = false;
  }, [gameOpen]);
  return null;
}
