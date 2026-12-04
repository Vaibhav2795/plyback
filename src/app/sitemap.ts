import type { MetadataRoute } from 'next';
import { getLeaderboards } from '@/lib/api/chesscomServer';
import { SITE_URL } from '@/lib/site';

export const revalidate = 86400;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const out: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/live`, lastModified: now, changeFrequency: 'always', priority: 0.8 },
    { url: `${SITE_URL}/top-players`, lastModified: now, changeFrequency: 'daily', priority: 0.8 },
    { url: `${SITE_URL}/compare`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
  ];
  const lb = await getLeaderboards();
  const names = new Set<string>();
  for (const k of ['live_blitz', 'live_bullet', 'live_rapid', 'daily']) for (const p of lb[k] ?? []) names.add(p.username.toLowerCase());
  for (const n of names) out.push({ url: `${SITE_URL}/player/${encodeURIComponent(n)}`, lastModified: now, changeFrequency: 'daily', priority: 0.6 });
  return out;
}
