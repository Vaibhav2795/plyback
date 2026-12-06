import { SITE_NAMES } from '@/lib/constants';
import type { Platform } from '@/types';

export type ApiErrorKind = 'notfound' | 'private' | 'ratelimit' | 'http';

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    readonly status: number,
  ) {
    super(kind === 'notfound' ? 'notfound' : `HTTP ${status}`);
  }
}

const KINDS: Record<number, ApiErrorKind> = { 404: 'notfound', 403: 'private', 410: 'private', 429: 'ratelimit' };

/** fetch() that turns unsuccessful statuses into typed errors. */
export async function request(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init);
  if (!response.ok) throw new ApiError(KINDS[response.status] ?? 'http', response.status);
  return response;
}

/** Requests and decodes JSON. */
export const requestJson = async (url: string, init?: RequestInit): Promise<unknown> => (await request(url, init)).json();

/** Whether the error means the thing does not exist. */
export const isNotFound = (error: unknown) => error instanceof ApiError && error.kind === 'notfound';

const RATE_LIMITED = (site: string) => `${site} is rate-limiting requests. Wait a minute and try again.`;

/** A short reason, for messages like "Couldn't load games (…)". */
export function describeError(error: unknown): string {
  if (error instanceof ApiError && error.kind === 'ratelimit') return 'rate limit reached, wait a minute';
  return error instanceof Error ? error.message : String(error);
}

/** "Couldn't load X (reason)." */
export const failureMessage = (what: string, error: unknown) => `Couldn't ${what} (${describeError(error)}).`;

/** The player was found, but their games couldn't be downloaded. */
export class GamesDownloadError extends Error {
  constructor(readonly reason: unknown) {
    super('games download failed');
  }
}

/** The message shown when a player can't be loaded: their profile, or after it their games. */
export function playerErrorMessage(error: unknown, username: string, platform: Platform): string {
  const site = SITE_NAMES[platform];
  if (error instanceof GamesDownloadError) {
    const { reason } = error;
    if (reason instanceof ApiError && reason.kind === 'ratelimit') return RATE_LIMITED(site);
    // A 404 here is the games download failing, not a missing player: the profile already loaded.
    const why = reason instanceof ApiError ? `HTTP ${reason.status}` : describeError(reason);
    return `Found ${username} on ${site}, but couldn't download their games (${why}). Try again in a few minutes.`;
  }
  if (error instanceof ApiError) {
    if (error.kind === 'notfound') return `No ${site} player called “${username}”. Check the spelling and try again.`;
    if (error.kind === 'private') return `${site} isn't sharing this profile. It may be private or closed.`;
    if (error.kind === 'ratelimit') return RATE_LIMITED(site);
  }
  return `Couldn't reach ${site} (${describeError(error)}). Check your connection and try again.`;
}
