// The link-preview image for a shared review. With card params (links from the Share button) it
// draws from those alone; a clean address-bar link makes it read the game (3s limit) instead.
import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';
import { GenericCardImage, ReviewCardImage } from '@/features/share/ReviewCardImage';
import { cardFromQuery, reviewCardData, CARD_H, CARD_W, type ReviewCardData } from '@/lib/share/reviewCard';
import { readImageTarget } from '@/lib/share/reviewLinks';
import { readSummary } from '@/lib/share/reviewSummary';
import { fetchReviewGame } from '@/lib/share/serverGame';

const DAY = 'public, max-age=86400, s-maxage=86400';
// The generic card is retried sooner, in case the game could not be fetched just then.
const HOUR = 'public, max-age=3600, s-maxage=3600';

async function cardFor(query: Record<string, string>): Promise<ReviewCardData | null> {
  const summary = readSummary(query);
  const fromParams = cardFromQuery(query, summary);
  if (fromParams) return fromParams;
  const target = readImageTarget(query);
  const game = target ? await fetchReviewGame(target) : null;
  return game ? reviewCardData(game, query.side === 'b', summary) : null;
}

export async function GET(request: NextRequest) {
  const query = Object.fromEntries(request.nextUrl.searchParams);
  let card: ReviewCardData | null = null;
  try {
    card = await cardFor(query);
  } catch {
    // Never an error: the generic card instead.
  }
  return new ImageResponse(card ? <ReviewCardImage data={card} /> : <GenericCardImage />, {
    width: CARD_W,
    height: CARD_H,
    headers: { 'Cache-Control': card ? DAY : HOUR },
  });
}
