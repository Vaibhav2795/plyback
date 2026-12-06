'use client';

// /r/… : a review at its own, shareable address. When the game is already open (opened from the
// games list, top players, a paste…) it is shown at once; otherwise it comes from this browser's
// saved reviews, or is fetched, and opens at ?m.
import { useEffect, useRef, useState } from 'react';
import { GameNotFound } from '@/features/notFound/GameNotFound';
import { PlayerDashboard } from '@/features/player/PlayerDashboard';
import { ReviewLoading } from './ReviewLoading';
import { capitalize } from '@/lib/format';
import type { SharedGame } from '@/lib/share/links';
import { loadSharedGame } from '@/lib/share/loadShared';
import { reviewTarget, sameTarget, targetPath, type ReviewTarget } from '@/lib/share/reviewLinks';
import { savedGames } from '@/lib/savedGames';
import { toRecord } from '@/lib/stats/records';
import { useGameSession } from '@/state/GameSession';
import type { Colour, SourceGame } from '@/types';

function toShared(target: ReviewTarget, side: Colour, ply: number): SharedGame {
  if (target.kind === 'chesscom')
    return { kind: 'chesscom', id: target.id, user: target.user, month: `${target.year}-${String(target.month).padStart(2, '0')}`, ply, side };
  if (target.kind === 'lichess') return { kind: 'lichess', id: target.id, ply, side };
  return { kind: 'pgn', pgn: target.pgn, ply, side };
}

/** Whose game it is: the side asked for (?side), else the Chess.com player in the address, else White. */
function perspective(game: SourceGame, target: ReviewTarget, side: Colour | null): string {
  if (side) return game[side].username;
  if (target.kind === 'chesscom') {
    if (game.black.username.toLowerCase() === target.user) return game.black.username;
    if (game.white.username.toLowerCase() === target.user) return game.white.username;
  }
  return game.white.username;
}

/** The player a link names, for "See their games" when the game can't be found. */
function linkedPlayer(target: ReviewTarget) {
  return target.kind === 'chesscom' ? { name: target.user, path: `/player/${encodeURIComponent(target.user)}` } : null;
}

/** `side` is null when the address doesn't say (?side=w|b). Malformed links 404 on the server. */
export function ReviewRoute({ target, side, ply }: { target: ReviewTarget; side: Colour | null; ply: number }) {
  const { open, openStandalone } = useGameSession();
  const [state, setState] = useState({ opening: false, error: '' });
  const showing = !!open && sameTarget(reviewTarget(open.record), target);
  const latest = useRef({ open, openStandalone });
  useEffect(() => {
    latest.current = { open, openStandalone };
  });
  const key = targetPath(target);

  useEffect(() => {
    const { open: current, openStandalone: show } = latest.current;
    if (current && sameTarget(reviewTarget(current.record), target)) return;
    // Reviewed on this device before: open the saved copy, with its analysis, at once.
    const saved = savedGames().find((s) => sameTarget(reviewTarget(toRecord(s.g, s.user)), target));
    if (saved) {
      // The side in the address wins over the side it was saved from.
      show(toRecord(saved.g, side ? saved.g[side].username : saved.user), 'saved', undefined, { ply });
      return;
    }
    let wanted = true;
    queueMicrotask(() => wanted && setState({ opening: true, error: '' }));
    loadSharedGame(toShared(target, side ?? 'white', ply))
      .then((game) => {
        if (!wanted) return;
        const record = toRecord(game, perspective(game, target, side));
        latest.current.openStandalone(record, 'import', `Shared game · ${capitalize(record.timeClass)}`, { ply, panel: ply ? 'analysis' : undefined });
        setState({ opening: false, error: '' });
      })
      .catch((error: Error) => {
        // The page says so itself (and records it); the reason only when it isn't simply missing.
        const reason = error.message === 'notfound' ? '' : `${error.message.replace(/\.$/, '')}.`;
        if (wanted) setState({ opening: false, error: reason || 'notfound' });
      });
    return () => {
      wanted = false;
    };
  }, [key, side, ply]); // eslint-disable-line react-hooks/exhaustive-deps -- once per address

  if (showing && !state.opening) return <PlayerDashboard />;
  if (state.error) {
    const player = linkedPlayer(target);
    return <GameNotFound playerName={player?.name} playerPath={player?.path} reason={state.error === 'notfound' ? undefined : state.error} />;
  }
  // Until the game is shown: the loading card, never the homepage.
  return <ReviewLoading />;
}
