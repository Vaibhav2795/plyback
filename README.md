# plyback.

Free chess game review in your browser: engine-rated moves, plain-English coaching and deep stats for any Chess.com or Lichess player. No sign-up, no ads.

**Live:** [plyback.xyz](https://plyback.xyz)

![Plyback: a reviewed game with move ratings, accuracy for both players and the Summary panel](docs/images/replay-desktop.png)

<p align="center">
  <img src="docs/images/home-desktop.png" alt="The Plyback home page with search and recent reviews" width="62%" />
  <img src="docs/images/replay-mobile.png" alt="Reviewing a game on a phone" width="24%" />
</p>

## Features

- **Replay with move ratings:** every move rated from Best to Blunder, with accuracy per player and per game phase, an evaluation graph and the turning points.
- **Plain-English coaching:** what went wrong, what to play instead and why, with named tactics (forks, pins, skewers, discovered attacks and more).
- **Find the better move:** replay pauses at your mistakes so you can try first, and you can play your own lines on the board.
- **Patterns and habits:** recurring mistakes across your recent games, each with positions to retry, plus deep stats on the player overview.
- **Opening tree:** your openings move by move, with scores and the lines that keep losing.
- **Live now:** the best games being played on Lichess right now (top rated, blitz, rapid, bullet, classical and official broadcasts), updating as they're played. Open one to watch it with the engine, an eval bar and every move rated. Broadcast games also show Replay's explanations, accuracy so far, the opening against the Lichess Masters database (down to the novelty), time per move, an eval graph, the players and the round's other boards.
- **Top players:** live Chess.com leaderboards and the top players' latest games.
- **Compare two players:** ratings, results, openings, accuracy and head-to-head.
- **Paste a PGN or a Lichess game link** to review any game.
- **Saved reviews:** recently reviewed games are cached in your browser, so reopening them is instant. Share them as a link, an image or an annotated PGN.
- **Installable PWA:** add it to your phone's home screen or your desktop.

## How it works

Games come from the public Chess.com and Lichess APIs. Stockfish 19, compiled to WebAssembly, analyses them in your browser, so no game is uploaded anywhere. Stats and saved reviews are stored on your device, in the browser's local storage.

## Tech stack

- [Next.js 16](https://nextjs.org) (App Router) with React 19 and TypeScript (strict)
- [Stockfish 19](https://stockfishchess.org) (lite, single-threaded NNUE WebAssembly build) in a Web Worker
- [chess.js](https://github.com/jhlywa/chess.js) 0.10.3 for move generation in standard chess
- [chessops](https://github.com/niklasf/chessops) for Chess960 / Freestyle broadcasts: reading the moves, legality, SAN and 960 castling (chess.js 0.10.3 can't castle in 960). See `src/lib/chess/variant.ts`
- CSS Modules, the [Inter](https://rsms.me/inter/) typeface
- `next/og` for share-link preview images
- [Vitest](https://vitest.dev) and Testing Library for unit and component tests, [Playwright](https://playwright.dev) for the end-to-end test
- ESLint, Prettier, GitHub Actions
- Optional: [GoatCounter](https://www.goatcounter.com) for privacy-friendly analytics, [Ko-fi](https://ko-fi.com) for support

## Getting started

Requirements: Node.js, the version in [`.nvmrc`](.nvmrc) (20.9 or newer works). With nvm, run `nvm use`.

```bash
npm install                  # also copies the Stockfish engine into public/engine (postinstall)
cp .env.example .env.local   # all settings are optional for local development
npm run dev                  # http://localhost:3000
```

### Scripts

| Script              | What it does                                                                              |
| ------------------- | ----------------------------------------------------------------------------------------- |
| `npm run dev`       | Development server at http://localhost:3000                                               |
| `npm run build`     | Production build                                                                          |
| `npm start`         | Serves the production build                                                               |
| `npm run lint`      | ESLint (Next.js core web vitals + TypeScript), no warnings allowed                        |
| `npm run typecheck` | `tsc --noEmit`                                                                            |
| `npm test`          | Vitest unit and component tests                                                           |
| `npm run test:e2e`  | Builds the app and runs the Playwright test in your installed Chrome, against mocked APIs |
| `npm run format`    | Formats everything with Prettier (`npm run format:check` only checks)                     |

### Settings (environment variables)

All are optional. See [`.env.example`](.env.example).

| Variable                        | What it does                                                                                     | Example                                  |
| ------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`          | Your live address, for canonical links, the sitemap and share-link previews                      | `https://plyback.xyz`                    |
| `NEXT_PUBLIC_KOFI`              | Ko-fi username for the floating "Buy me a coffee" button and the Support link. Empty hides them. | `plyback`                                |
| `NEXT_PUBLIC_GOATCOUNTER`       | GoatCounter count address. Empty disables analytics.                                             | `https://plyback.goatcounter.com/count`  |
| `NEXT_PUBLIC_GOATCOUNTER_DEBUG` | `1` also counts from localhost in `npm run dev` (development builds only)                        | (empty)                                  |
| `NEXT_PUBLIC_REPO_URL`          | Public source code repository, linked as "Source code" in the footer. Empty hides the link.      | `https://github.com/Vaibhav2795/plyback` |

These are built into the app, so changing one needs a rebuild (and on Vercel, a redeploy).

These are read only by the server and never sent to the browser:

| Variable                               | What it does                                                                                                                                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LICHESS_TOKEN`                        | A Lichess API token (no scopes needed) for `/api/explorer/masters`, which the live broadcast page uses for opening history. Without it the Masters database may refuse the calls.                                                                 |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Optional. Vercel KV / Upstash Redis (REST), for counting how often visitors open each broadcast over 7 days, a tie-break on the Tournaments tab. `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` work too. Without them nothing is counted. |

### Tournaments on /live

The Tournaments tab lists Lichess's active broadcasts (`/api/broadcast/top`, cached 60 seconds) in this order: events pinned in [`src/config/featuredBroadcasts.ts`](src/config/featuredBroadcasts.ts) (by tour id or a keyword in the name), then Lichess's tier, then within a tier live rounds first, the round's average rating, its number of GMs and Plyback views. Edit that file to pin an event.

## Project structure

Layers depend only downwards: routes → features → shared UI → `lib`. Nothing in `lib` imports React.

```
src/
  app/              Routes only: pages, metadata, share-link routes (/r/…), manifest, sitemap, robots, icons
  features/         One folder per feature, with its components, hooks and CSS Modules
    shell/          Header, footer, loading screen, menus, toasts, analytics tracker
    home/           Hero, search, recent players, saved reviews
    player/         Player dashboard, tabs, profile header
    overview/       Stat tiles, rating chart, results, openings, head-to-head, insights
    games/          Filters, the games table and its hover preview
    habits/         Habits report
    opening-tree/   Your openings as a tree
    replay/         Board, move controls, side panels, analysis state
    deep/           Re-analysing a review at a greater depth
    share/          Share links, preview and downloadable images, PGN export
    live/           Live games from Lichess: the lobby, its live updates, and the single-game viewer
    top-players/    Leaderboards and a top player's games
    compare/        Two players side by side
    paste/          Paste a PGN or game link
    install/        Install prompt
    support/        Ko-fi button
  components/ui/    Shared building blocks: buttons, tables, tabs, sheets, menus, mini board…
  lib/              Pure logic: chess, analysis, stats, API clients, engine client, storage
  hooks/            Small reusable hooks
  state/            Player session, open game, navigation, in-memory view state
  types/            Shared types
  styles/           Global styles and the chess piece images
tests/              unit/ and components/ (Vitest), e2e/ (Playwright), fixtures/ (synthetic API data)
scripts/            copy-engine.mjs: copies Stockfish into public/engine on install
```

## Deployment

### Vercel

1. Import the GitHub repository at [vercel.com/new](https://vercel.com/new) and keep the defaults (Next.js is detected automatically).
2. Under **Settings → Environment Variables**, add the variables above for **Production** (at least `NEXT_PUBLIC_SITE_URL`; `NEXT_PUBLIC_KOFI`, `NEXT_PUBLIC_GOATCOUNTER` and `NEXT_PUBLIC_REPO_URL` if you use them), then redeploy.
3. Add your domain under **Settings → Domains**.

The player pages (`/player/{username}`, `/lichess/{username}`) and share-link previews are rendered on the server, so a static export is not enough.

> **Vercel's free (Hobby) plan** is for non-commercial personal use. Check Vercel's current Fair Use Guidelines if you add donations, affiliate links or ads, or use the Pro plan.

### Analytics

With `NEXT_PUBLIC_GOATCOUNTER` set, every page view (with its title) and a few named events are counted, only on `plyback.xyz` and `www.plyback.xyz`. Paths are sent as they are; PGNs, tokens and long query values are never sent, and no usernames or personal data go with events.

## Known limits

- **Habits** are analysed at engine depth 10 for speed: treat single positions as a guide and repeated patterns as the signal.
- **Tactic names** come from board geometry. They are conservative and will sometimes miss one.
- **Lichess downloads** are capped at the newest 600 games for 7, 30 and 90 days, and 1,000 for All Time.
- **Saved reviews** stay in the browser they were made in (up to 60). Clear them from the Menu or the footer.
- Plyback needs a connection to load games.

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md), and please follow the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues privately as described in [SECURITY.md](SECURITY.md).

## Support

Plyback is free, with no ads. If it helps your chess, you can [buy me a coffee on Ko-fi](https://ko-fi.com/plyback).

## Credits & licences

- **[Stockfish](https://stockfishchess.org)** (GPL-3.0), via [stockfish.js](https://github.com/nmrugg/stockfish.js) by Nathan Rugg
- **[chess.js](https://github.com/jhlywa/chess.js)** (BSD-2-Clause) for move generation
- **[chessops](https://github.com/niklasf/chessops)** (GPL-3.0-or-later) for Chess960 games
- **Chess pieces** ("cburnett" set) by Colin M.L. Burnett (CC BY-SA 3.0)
- **[Inter](https://rsms.me/inter/)** typeface by Rasmus Andersson (SIL Open Font License 1.1)
- **Data** from the [Chess.com Published-Data API](https://www.chess.com/news/view/published-data-api) and the [Lichess API](https://lichess.org/api)

Plyback is an independent project, not affiliated with or endorsed by Chess.com or Lichess.

Chess.com welcomes non-commercial independent tools that use its public data, and asks that they don't use its name or branding or copy its interface. Ask Chess.com before making Plyback a paid product.

## Licence

Plyback is free software, released under the [GNU General Public License v3.0 or later](LICENSE). Because it ships Stockfish (GPL-3.0) to the browser, the full source code must stay available: keep this repository public and linked from the site (`NEXT_PUBLIC_REPO_URL`).
