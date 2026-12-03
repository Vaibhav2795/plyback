// POST /api/live/view {tourId}: one Plyback visitor opened a broadcast today (the browser sends it
// at most once a day per event). Feeds the "Plyback popularity" tie-break on the Tournaments tab.
// Without KV set up it does nothing.
import { NextResponse } from 'next/server';
import { countView, popularityEnabled } from '@/lib/live/popularity';
import { isActiveTour } from '@/lib/live/server';

export const dynamic = 'force-dynamic';

const TOUR_ID = /^[A-Za-z0-9]{8}$/;
const done = (status: number) => new NextResponse(null, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: Request) {
  if (!popularityEnabled()) return done(204);
  const body: unknown = await request.json().catch(() => null);
  const tourId = body && typeof body === 'object' && 'tourId' in body ? (body as { tourId: unknown }).tourId : null;
  if (typeof tourId !== 'string' || !TOUR_ID.test(tourId)) return done(400);
  try {
    if (!(await isActiveTour(tourId))) return done(404);
    await countView(tourId);
    return done(204);
  } catch {
    return done(503);
  }
}
