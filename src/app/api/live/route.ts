// GET /api/live: the live lobby (Lichess TV games and broadcast rounds), shared by every visitor
// for 30 seconds on the server and at the CDN.
import { NextResponse } from 'next/server';
import { getLobby, RateLimited } from '@/lib/live/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const lobby = await getLobby();
    return NextResponse.json(lobby, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=30' } });
  } catch (error) {
    const limited = error instanceof RateLimited;
    return NextResponse.json(
      { error: limited ? 'Lichess is busy. Live games will be back in a minute.' : "Live games couldn't be loaded from Lichess." },
      { status: limited ? 503 : 502, headers: { 'Cache-Control': 'no-store', ...(limited ? { 'Retry-After': '60' } : {}) } },
    );
  }
}
