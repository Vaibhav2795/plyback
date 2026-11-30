// Shared by the /r/… pages: their title, description and preview image, from the link alone
// (no fetching), so crawlers get complete meta tags straight away.
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { reviewImagePath, type ReviewTarget } from '@/lib/share/reviewLinks';
import { cardFromQuery, reviewCardData, type ReviewCardData } from '@/lib/share/reviewCard';
import { fetchReviewGame, isPreviewCrawler, reviewGameMissing } from '@/lib/share/serverGame';
import { readSummary } from '@/lib/share/reviewSummary';
import { SITE_NAME, SITE_URL } from '@/lib/site';

export type Query = Record<string, string | string[] | undefined>;

const GENERIC_TITLE = 'Game review | Plyback';
const GENERIC_DESCRIPTION = 'Engine-rated moves and plain-English coaching for this chess game, free in your browser.';

/** The page's own address, query included, on the canonical domain. */
function pageUrl(path: string, query: Query) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (typeof value === 'string') search.set(key, value);
  const text = search.toString().replace(/%2C/gi, ',');
  return `${SITE_URL}${path}${text ? `?${text}` : ''}`;
}

/**
 * The card for the page's preview: from the link's own params, or, for a clean address-bar link
 * opened by a link-preview crawler, from the game itself (3s limit). People never wait for it.
 */
async function previewCard(target: ReviewTarget | null, query: Query): Promise<ReviewCardData | null> {
  if (!target) return null;
  const summary = readSummary(query);
  const fromParams = cardFromQuery(query, summary);
  if (fromParams) return fromParams;
  const agent = (await headers()).get('user-agent') ?? '';
  if (!isPreviewCrawler(agent)) return null;
  const game = await fetchReviewGame(target);
  return game ? reviewCardData(game, query.side === 'b', summary) : null;
}

export async function reviewMetadata(target: ReviewTarget | null, query: Query, path: string): Promise<Metadata> {
  const card = await previewCard(target, query);
  const white = card ? (card.flipped ? card.top : card.bottom) : null;
  const black = card ? (card.flipped ? card.bottom : card.top) : null;
  const title = card && white && black ? `${white.name} vs ${black.name} · ${card.result} | Plyback` : GENERIC_TITLE;
  let description = GENERIC_DESCRIPTION;
  if (card && white && black) {
    const rated = (p: typeof white) => `${p.name}${p.rating ? ` (${p.rating})` : ''}`;
    const accuracy = white.accuracy != null && black.accuracy != null ? ` Accuracy ${white.accuracy.toFixed(1)} / ${black.accuracy.toFixed(1)}.` : '';
    const details = [card.timeControl, card.date].filter(Boolean).join(', ');
    description = `${rated(white)} vs ${rated(black)}${details ? `, ${details}` : ''}, ${card.result}.${accuracy} Every move rated, with plain-English explanations.`;
  }
  const url = pageUrl(path, query);
  const image = {
    url: `${SITE_URL}${reviewImagePath(query, target)}`,
    width: 1200,
    height: 630,
    alt: title.replace(' | Plyback', ' · game review on Plyback'),
  };
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    robots: { index: false, follow: true },
    openGraph: { title, description, url, siteName: SITE_NAME, type: 'website', images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

/**
 * A real 404 for a review link that can't be read, and, for crawlers (which can't run the page),
 * for a game that doesn't exist. People get the page, which says so itself if the game is gone.
 */
export async function requireReview(target: ReviewTarget | null): Promise<ReviewTarget> {
  if (!target) notFound();
  const agent = (await headers()).get('user-agent') ?? '';
  if (isPreviewCrawler(agent) && (await reviewGameMissing(target))) notFound();
  return target;
}
