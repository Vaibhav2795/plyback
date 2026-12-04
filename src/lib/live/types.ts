// Live games on Lichess: the lobby's shape, shared by the server route and the client.
import type { LiveTournament } from './tournaments';

/** Lobby tabs other than Tournaments, and the Lichess TV channel behind each. */
export const LIVE_CHANNELS = ['best', 'blitz', 'rapid', 'bullet', 'classical'] as const;
export type LiveChannel = (typeof LIVE_CHANNELS)[number];

export interface LivePlayer {
  name: string;
  title?: string;
  rating?: number;
  /** Milliseconds left when the clocks were read, or null when unknown. */
  clock: number | null;
}

export interface LiveGame {
  /** A Lichess game id, or a broadcast board's chapter id. */
  id: string;
  kind: 'game' | 'broadcast';
  /** bullet, blitz, rapid, classical… */
  speed: string;
  /** The TV channels listing it (games only). */
  channels: LiveChannel[];
  white: LivePlayer;
  black: LivePlayer;
  fen: string;
  /** The last move in UCI (e2e4), for the highlight. */
  lastMove: string | null;
  /** Half-moves played. */
  ply: number;
  /** When the clocks were read (ms since 1970); the side to move's clock runs from here. Null: not running. */
  clockAt: number | null;
  /** "3+0", "½+0", or the broadcast's speed. */
  timeControl: string;
  /** "1-0", "0-1" or "½-½" once finished; null while it is being played. */
  result: string | null;
  /** Why it ended, as the source says (Lichess's status: mate, resign, outoftime…), when it does. */
  termination?: string;
  /** The game on lichess.org. */
  url: string;
  /** Broadcasts only: the round (its study id), for the viewer. */
  round?: string;
}

export interface LiveLobby {
  fetchedAt: number;
  games: LiveGame[];
  /** Each TV channel's current main game, shown first in its tab. */
  featured: string[];
  /** Active broadcasts, ranked (see tournaments.ts). */
  tournaments: LiveTournament[];
  /** Active broadcasts left out of the list. */
  moreTournaments: number;
}

/** The page a lobby card opens. */
export const liveGamePath = (game: Pick<LiveGame, 'id' | 'kind' | 'round'>) =>
  game.kind === 'broadcast' && game.round ? `/live/broadcast/${game.round}/${game.id}` : `/live/game/${game.id}`;
