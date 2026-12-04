'use client';

import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { feedOutcome, type Feed } from '@/lib/live/feed';
import { BroadcastGameView } from '../broadcast/BroadcastGameView';
import { gameTitle } from '../GameResult';
import { useGameFeed } from './useFeed';
import { LiveGameView } from './LiveGameView';

/** Names the tab after the players once they are known, and the result once it's over. */
export function useGameTitle(feed: Feed, ready: boolean) {
  const outcome = feedOutcome(feed);
  useDocumentTitle(ready ? gameTitle({ w: feed.white.name, b: feed.black.name }, outcome) : null);
}

export function LiveLichessGame({ id }: { id: string }) {
  const state = useGameFeed(id);
  useGameTitle(state.feed, !!state.feed.title);
  return <LiveGameView state={state} url={`https://lichess.org/${id}`} reviewPath={`/r/l/${id}`} />;
}

/** A broadcast board, followed through its round's stream. A new board starts afresh at its newest move. */
export function LiveBroadcastGame({ round, game }: { round: string; game: string }) {
  return <BroadcastGameView key={game} round={round} game={game} />;
}
