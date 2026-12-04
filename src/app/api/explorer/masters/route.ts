// GET /api/explorer/masters?fen=… : the Lichess Masters database for a position, through our
// server so the token stays private. Cached for 7 days here and at the CDN.
import { NextResponse, type NextRequest } from 'next/server';
import { getMasters, MASTERS_TTL_S, MastersRateLimited, normaliseFen } from '@/lib/live/mastersServer';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const fen = normaliseFen(request.nextUrl.searchParams.get('fen'));
  if (!fen) return NextResponse.json({ error: 'Give a position as ?fen=…' }, { status: 400 });
  try {
    const position = await getMasters(fen);
    return NextResponse.json(position, {
      headers: { 'Cache-Control': `public, max-age=86400, s-maxage=${MASTERS_TTL_S}, stale-while-revalidate=86400` },
    });
  } catch (error) {
    const limited = error instanceof MastersRateLimited;
    return NextResponse.json(
      { error: limited ? 'The opening database is busy. Try again in a minute.' : "The opening database couldn't be reached." },
      { status: limited ? 503 : 502, headers: { 'Cache-Control': 'no-store', ...(limited ? { 'Retry-After': '60' } : {}) } },
    );
  }
}
