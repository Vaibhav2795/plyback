// Finds a shared game on the server, for link previews of clean links (no card params).
// Gives up after 3 seconds and never throws: null means "show the generic card".
import { monthUrl, parseGames } from '@/lib/api/chesscom';
import { parseGame } from '@/lib/api/lichess';
import { gameFromPgn } from '@/lib/chess/importPgn';
import { API_HEADERS } from '@/lib/site';
import type { SourceGame } from '@/types';
import type { ReviewTarget } from './reviewLinks';

const DAY = 86_400;
export const FETCH_TIMEOUT_MS = 3000;

/** The game definitely doesn't exist (as opposed to a slow or failing API). */
class Missing extends Error {}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { ...API_HEADERS, Accept: 'application/json' },
    next: { revalidate: DAY },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (response.status === 404) throw new Missing();
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function lookUp(target: ReviewTarget): Promise<SourceGame> {
  if (target.kind === 'pgn') return { ...gameFromPgn(target.pgn), imported: true };
  if (target.kind === 'lichess') return parseGame(await getJson(`https://lichess.org/game/export/${target.id}?pgnInJson=true&clocks=false&opening=true`));
  // The month in the link is in UTC; look either side in case Chess.com filed it differently.
  for (const shift of [0, -1, 1]) {
    const date = new Date(Date.UTC(target.year, target.month - 1 + shift, 1));
    const games = parseGames(
      await getJson(monthUrl(target.user, date.getUTCFullYear(), date.getUTCMonth() + 1)).catch((error) => {
        // A month with no games is just empty; a missing player is missing.
        if (error instanceof Missing && shift !== 0) return { games: [] };
        throw error;
      }),
    );
    const game = games.find((g) => g.url.endsWith(`/${target.id}`));
    if (game) return game;
  }
  throw new Missing();
}

export async function fetchReviewGame(target: ReviewTarget): Promise<SourceGame | null> {
  return lookUp(target).catch(() => null);
}

/**
 * Whether the game certainly doesn't exist: the API answered 404, or the player's month has no
 * such game. A slow or failing API is not "missing" (the page still loads for people).
 */
export async function reviewGameMissing(target: ReviewTarget): Promise<boolean> {
  if (target.kind === 'pgn') return false;
  return lookUp(target).then(
    () => false,
    (error) => error instanceof Missing,
  );
}

/** Link-preview crawlers. Only they wait for the game in the page's metadata; people never do. */
export const isPreviewCrawler = (userAgent: string) =>
  /bot|crawler|spider|preview|facebookexternalhit|facebookcatalog|whatsapp|slack|discord|telegram|twitter|linkedin|embedly|pinterest|skype|vkshare|redditbot|applebot|google/i.test(
    userAgent,
  );
