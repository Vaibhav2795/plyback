// Tells the server a visitor opened a broadcast, at most once per event per day: the key holds
// today's date (UTC), so the same visitor counts again tomorrow. The server ignores it when KV
// isn't set up. Nothing personal is sent: only the event's id.

const KEY = 'plyback:tour-views';

type Seen = { day: string; tours: string[] };

const today = (now: number) => new Date(now).toISOString().slice(0, 10);

/** Records the view and says whether it is the first today (so it should be sent). */
export function firstViewToday(storage: Pick<Storage, 'getItem' | 'setItem'>, tourId: string, now = Date.now()): boolean {
  const day = today(now);
  let seen: Seen = { day, tours: [] };
  try {
    const stored = JSON.parse(storage.getItem(KEY) ?? 'null') as Seen | null;
    if (stored?.day === day && Array.isArray(stored.tours)) seen = stored;
  } catch {
    // A broken value starts the day afresh.
  }
  if (seen.tours.includes(tourId)) return false;
  try {
    storage.setItem(KEY, JSON.stringify({ day, tours: [...seen.tours, tourId] }));
  } catch {
    return false; // Storage full or blocked: don't count what can't be de-duplicated.
  }
  return true;
}

export function countTourView(tourId: string): void {
  try {
    if (!firstViewToday(localStorage, tourId)) return;
  } catch {
    return;
  }
  fetch('/api/live/view', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tourId }), keepalive: true }).catch(
    () => {},
  );
}
