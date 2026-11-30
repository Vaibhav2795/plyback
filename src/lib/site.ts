export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://plyback.xyz').replace(/\/$/, '');
export const SITE_NAME = 'Plyback';
export const SITE_TAGLINE = 'Replay and understand your chess games';
export const SITE_DESCRIPTION =
  "Free chess game analysis: engine-rated moves, plain-English explanations and deep stats for your Chess.com history, any PGN or Lichess game, and the world's top players. No sign-up.";

/** Chess.com asks API users to identify themselves. */
export const API_HEADERS = { 'User-Agent': `Plyback (+${SITE_URL})` };

/** The public source code repository (GPL), linked from the footer. Empty hides the link. */
export const REPO_URL = (process.env.NEXT_PUBLIC_REPO_URL || '').trim();
