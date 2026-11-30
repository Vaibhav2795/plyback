// Shared by the /r/… pages: their title, description and preview image.
import type { Metadata } from 'next';
import { reviewOgPath, replayAddress, type ReviewTarget } from '@/lib/share/reviewLinks';
import { gameResult } from '@/lib/share/reviewCard';
import { readSummary } from '@/lib/share/reviewSummary';
import { fetchReviewGame } from '@/lib/share/serverGame';
import { capitalize } from '@/lib/format';

export type Query = Record<string, string | string[] | undefined>;

const GENERIC: Metadata = { title: { absolute: 'Game review | Plyback' }, description: 'Engine-rated moves and plain-English coaching for this chess game.' };

export async function reviewMetadata(target: ReviewTarget | null, query: Query): Promise<Metadata> {
  const robots = { index: false, follow: true };
  if (!target) return { ...GENERIC, robots };
  const image = { url: reviewOgPath(target, query), width: 1200, height: 630, alt: 'Game review on Plyback' };
  const game = await fetchReviewGame(target);
  const base: Metadata = { ...GENERIC, robots, openGraph: { type: 'article', images: [image] }, twitter: { card: 'summary_large_image', images: [image] } };
  if (!game) return base;
  const { white, black } = game;
  const result = gameResult(game);
  const title = `${white.username} vs ${black.username} · ${result} | Plyback`;
  const summary = readSummary(query);
  const accuracy =
    summary.white.accuracy != null && summary.black.accuracy != null
      ? ` Accuracy ${summary.white.accuracy.toFixed(1)} / ${summary.black.accuracy.toFixed(1)}.`
      : '';
  const rating = (r: number | '?') => (typeof r === 'number' ? ` (${r})` : '');
  const description = `${white.username}${rating(white.rating)} vs ${black.username}${rating(black.rating)}, ${capitalize(game.time_class || 'game')}, ${result}.${accuracy} Every move rated, with plain-English explanations.`;
  return {
    ...base,
    title: { absolute: title },
    description,
    openGraph: { type: 'article', title, description, images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

/** Where the opener sends the visitor. */
export const openerAddress = (target: ReviewTarget | null, query: Query) => (target ? replayAddress(target, query.side === 'b') : null);
