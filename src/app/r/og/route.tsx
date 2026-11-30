// The link-preview image for a shared review: /r/og?k=c|l|p&… (see reviewOgPath).
import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';
import { GenericCardImage, ReviewCardImage } from '@/features/share/ReviewCardImage';
import { reviewCardData, CARD_H, CARD_W } from '@/lib/share/reviewCard';
import { readOgTarget } from '@/lib/share/reviewLinks';
import { readSummary } from '@/lib/share/reviewSummary';
import { fetchReviewGame } from '@/lib/share/serverGame';

// Crawlers fetch this once per share; keep it for a day at the edge.
const CACHE = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800';

export async function GET(request: NextRequest) {
  const query = Object.fromEntries(request.nextUrl.searchParams);
  const options = { width: CARD_W, height: CARD_H, headers: { 'Cache-Control': CACHE } };
  try {
    const target = readOgTarget(query);
    const game = target ? await fetchReviewGame(target) : null;
    if (game) return new ImageResponse(<ReviewCardImage data={reviewCardData(game, query.side === 'b', readSummary(query))} />, options);
  } catch {
    // Fall through to the generic card.
  }
  return new ImageResponse(<GenericCardImage />, options);
}
