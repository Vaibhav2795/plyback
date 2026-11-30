import type { SourceGame } from '@/types';

const ecoUrlOf = (game: Partial<SourceGame>) => game.eco || ((game.pgn ?? '').match(/\[ECOUrl "([^"]+)"\]/)?.[1] ?? '');

/** The opening family from Chess.com's opening URL, for example "Sicilian Defense". */
export function openingName(game: Partial<SourceGame>): string {
  const slug = (ecoUrlOf(game).split('/openings/')[1] ?? '').split('?')[0];
  if (!slug) return 'Unknown opening';
  const words = slug.split(/-\d/)[0].replace(/-/g, ' ').replace(/\.+/g, '').trim().split(/\s+/);
  const familyEnd = words.findIndex((w) => /^(Defense|Opening|Gambit|Game|Attack|System)$/.test(w));
  return words.slice(0, familyEnd >= 0 ? familyEnd + 1 : 3).join(' ');
}

/**
 * How many half-moves the game stayed in its named opening line, or 0 when unknown.
 * Lichess reports this directly. Chess.com encodes it in the opening URL: the slug ends
 * with the line's moves (for example "...3.Bc4-Bc5" or "...6...e5"), so the highest move
 * number, doubled and adjusted for whose move it was, is the depth.
 */
export function namedPlies(game: Partial<SourceGame>): number {
  if (game.bookPly) return game.bookPly;
  const slug = decodeURIComponent((ecoUrlOf(game).split('/openings/')[1] ?? '').split('?')[0]);
  let plies = 0;
  for (const match of slug.matchAll(/(\d+)\.(\.\.)?[A-Za-z]/g)) plies = Math.max(plies, (Number(match[1]) - 1) * 2 + (match[2] ? 2 : 1));
  return plies;
}

/** Moves treated as book when rating a game: at least 2, at most 24, 6 when unknown. */
export const bookPlies = (game: Partial<SourceGame>) => Math.min(Math.max(namedPlies(game) || 6, 2), 24);
