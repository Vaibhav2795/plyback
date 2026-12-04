// How often Plyback visitors open each broadcast, over the last 7 days: one sorted set per day
// in Upstash Redis (Vercel KV is the same service), through its REST API so no client library is
// needed. Optional: without KV_REST_API_URL/TOKEN (or UPSTASH_REDIS_REST_URL/TOKEN) nothing is
// stored and every count is 0. Server only; the token never reaches the browser.

const DAY_MS = 24 * 3600_000;
const WINDOW_DAYS = 7;
/** Each day's set outlives the window by a day, then expires by itself. */
const KEEP_S = (WINDOW_DAYS + 1) * 24 * 3600;
const READ_TTL_MS = 5 * 60_000;

function kv(): { url: string; token: string } | null {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}

export const popularityEnabled = () => kv() !== null;

/** "views:2026-12-03" for the day `at` falls in (UTC). */
export const dayKey = (at: number) => `views:${new Date(at).toISOString().slice(0, 10)}`;

async function pipeline(commands: (string | number)[][]): Promise<unknown[]> {
  const store = kv();
  if (!store) return [];
  const response = await fetch(`${store.url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${store.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
    cache: 'no-store',
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) throw new Error(`KV answered ${response.status}`);
  return ((await response.json()) as { result?: unknown }[]).map((item) => item.result);
}

/** Counts one open of a tour today. */
export async function countView(tourId: string, now = Date.now()): Promise<void> {
  const key = dayKey(now);
  await pipeline([
    ['ZINCRBY', key, 1, tourId],
    ['EXPIRE', key, KEEP_S],
  ]);
}

/** Sums ZRANGE … WITHSCORES answers (flat [member, score, …] lists) by member. */
export function sumDays(days: unknown[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const day of days) {
    const flat = Array.isArray(day) ? day : [];
    for (let i = 0; i + 1 < flat.length; i += 2) totals[String(flat[i])] = (totals[String(flat[i])] ?? 0) + (Number(flat[i + 1]) || 0);
  }
  return totals;
}

let cached: { at: number; views: Record<string, number> } | null = null;

/** Opens per tour id over the last 7 days, read at most every 5 minutes. Empty without KV. */
export async function weeklyViews(now = Date.now()): Promise<Record<string, number>> {
  if (!popularityEnabled()) return {};
  if (cached && now - cached.at < READ_TTL_MS) return cached.views;
  const days = Array.from({ length: WINDOW_DAYS }, (_, i) => ['ZRANGE', dayKey(now - i * DAY_MS), 0, -1, 'WITHSCORES']);
  const views = sumDays(await pipeline(days));
  cached = { at: now, views };
  return views;
}
