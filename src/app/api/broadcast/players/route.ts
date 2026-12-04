// GET /api/broadcast/players?tour=… : a broadcast's standings, through our server. Lichess serves
// /broadcast/{tourId}/players with CORS headers for localhost only, so browsers on plyback.xyz
// can't read it directly. Cached for a minute here and at the CDN (standings change between
// games, not during them).
import { NextResponse, type NextRequest } from 'next/server';
import { API_HEADERS } from '@/lib/site';

export const dynamic = 'force-dynamic';
const TTL_S = 60;

export async function GET(request: NextRequest) {
  const tour = request.nextUrl.searchParams.get('tour') ?? '';
  if (!/^[A-Za-z0-9]{8}$/.test(tour)) return NextResponse.json({ error: 'Give a broadcast as ?tour=…' }, { status: 400 });
  try {
    const response = await fetch(`https://lichess.org/broadcast/${tour}/players`, {
      headers: { ...API_HEADERS, Accept: 'application/json' },
      next: { revalidate: TTL_S },
      signal: AbortSignal.timeout(8000),
    });
    // A broadcast without standings is a 404 from Lichess: pass it on, so the page stops asking.
    if (response.status === 404) return NextResponse.json({ error: 'No standings' }, { status: 404, headers: { 'Cache-Control': `public, s-maxage=${TTL_S}` } });
    if (!response.ok) return NextResponse.json({ error: `Lichess answered ${response.status}` }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
    return NextResponse.json(await response.json(), {
      headers: { 'Cache-Control': `public, max-age=${TTL_S}, s-maxage=${TTL_S}, stale-while-revalidate=300` },
    });
  } catch {
    return NextResponse.json({ error: "Lichess couldn't be reached" }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
