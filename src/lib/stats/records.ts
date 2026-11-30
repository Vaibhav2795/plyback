import { openingName } from '@/lib/chess/book';
import { DRAW_REASONS, END_REASONS, SITE_NAMES } from '@/lib/constants';
import type { EndReason, GameRecord, Platform, Result, SourceGame } from '@/types';

/** A game seen from `user`'s side. When they did not play in it, from Black's. */
export function toRecord(game: SourceGame, user: string): GameRecord {
  const wanted = (user || '').toLowerCase();
  const colour = game.white.username.toLowerCase() === wanted ? 'white' : 'black';
  const opponentColour = colour === 'white' ? 'black' : 'white';
  const own = game[colour];
  const other = game[opponentColour];
  let result: Result = DRAW_REASONS.has(own.result) ? 'D' : 'L';
  if (own.result === 'win') result = 'W';
  return {
    source: game,
    colour,
    opponentColour,
    username: own.username,
    rating: own.rating,
    opponentRating: other.rating,
    opponent: other.username,
    result,
    // A win is described by how the opponent lost.
    endReason: result === 'W' ? other.result : own.result,
    timeClass: game.time_class,
    endedAt: game.end_time * 1000,
    opening: game.openingName || openingName(game),
    accuracy: game.accuracies?.[colour],
    rules: game.rules,
    url: game.url,
    imported: game.imported,
  };
}

/** Readable form of a result code. */
export const endReasonLabel = (reason: string) => END_REASONS[reason as EndReason] ?? reason;

export const RESULT_LABELS: Record<Result, string> = { W: 'Won', L: 'Lost', D: 'Draw' };

/** Whether the record belongs to the player whose profile is loaded. */
export const isOwnGame = (record: GameRecord, user: string) => !!user && (record.username || '').toLowerCase() === user;

/**
 * "Draw", "hikaru won" or "magnus lost". Always the player's name: the searched player is often
 * someone else, so Plyback never assumes it is "you".
 */
export function resultSentence(record: GameRecord) {
  if (record.result === 'D') return 'Draw';
  return `${record.username} ${record.result === 'W' ? 'won' : 'lost'}`;
}

/** Which site a game address belongs to, if either. */
export function platformOfUrl(url: string): Platform | null {
  if (/lichess\.org/.test(url)) return 'lichess';
  return /chess\.com/.test(url) ? 'chesscom' : null;
}

/** The site’s name for a game address, or empty. */
export const siteLabelOfUrl = (url: string) => {
  const platform = platformOfUrl(url);
  return platform ? SITE_NAMES[platform] : '';
};
