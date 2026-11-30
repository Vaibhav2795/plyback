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

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { ...API_HEADERS, Accept: 'application/json' },
    next: { revalidate: DAY },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export async function fetchReviewGame(target: ReviewTarget): Promise<SourceGame | null> {
  try {
    if (target.kind === 'pgn') return { ...gameFromPgn(target.pgn), imported: true };
    if (target.kind === 'lichess') return parseGame(await getJson(`https://lichess.org/game/export/${target.id}?pgnInJson=true&clocks=false&opening=true`));
    const games = parseGames(await getJson(monthUrl(target.user, target.year, target.month)));
    return games.find((g) => g.url.endsWith(`/${target.id}`)) ?? null;
  } catch {
    return null;
  }
}

/** Link-preview crawlers. Only they wait for the game in the page's metadata; people never do. */
export const isPreviewCrawler = (userAgent: string) =>
  /bot|crawler|spider|preview|facebookexternalhit|facebookcatalog|whatsapp|slack|discord|telegram|twitter|linkedin|embedly|pinterest|skype|vkshare|redditbot|applebot|google/i.test(
    userAgent,
  );
