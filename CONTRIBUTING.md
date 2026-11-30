# Contributing to Plyback

Thanks for helping. Bug reports, ideas and pull requests are all welcome.

## Setup

1. Install Node.js (the version in [`.nvmrc`](.nvmrc); with nvm, run `nvm use`).
2. Install dependencies. This also copies the Stockfish engine into `public/engine`:

   ```bash
   npm install
   ```

3. Copy the example settings (all optional for local work) and start the dev server:

   ```bash
   cp .env.example .env.local
   npm run dev   # http://localhost:3000
   ```

## Branches and commits

- Branch from `main` and name the branch after the change: `feat/opening-tree-search`, `fix/replay-clock`, `docs/readme-setup`, `chore/deps`.
- Write commit messages in the [Conventional Commits](https://www.conventionalcommits.org/) style:

  ```
  feat(replay): show the clock time spent on each move
  fix(games): keep the filter when the period changes
  docs: explain the share-link format
  ```

  Common types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`.

## Before opening a pull request

Run the same checks as CI. All of them must pass with no warnings:

```bash
npm run lint
npm run typecheck
npm run format:check   # or `npm run format` to fix
npm test
npm run test:e2e       # builds the app and runs the browser test against mocked APIs
```

The end-to-end test uses your installed Google Chrome and never calls Chess.com or Lichess: every request to another site is answered from `tests/fixtures/`. To regenerate those fixtures, run `node tests/fixtures/generate.mjs`.

In the pull request, include before/after screenshots on desktop and on a phone-sized screen (about 390px wide) for any visible change.

## Design and code guidelines

- **Keep the UI monochrome and icon-free.** Colour is reserved for meaning (move ratings, wins and losses). Prefer words over new icons.
- Every change should work on phones: 44px tap targets, no sideways scrolling, nothing hidden behind hover only.
- Respect `prefers-reduced-motion` for any animation.
- Strict TypeScript, CSS Modules, and no `dangerouslySetInnerHTML` (except JSON-LD).
- Keep layers separate: routes (`src/app`) → features → shared UI (`src/components/ui`) → logic (`src/lib`, no React).
- Pure logic in `src/lib` gets unit tests in `tests/unit`.
- Nothing is uploaded: games come from public APIs and are analysed in the browser. Keep it that way.

## Reporting bugs and security issues

Use the issue templates for bugs and ideas. For security problems, see [SECURITY.md](SECURITY.md) and report privately.

By contributing, you agree that your contributions are licensed under the [GPL-3.0-or-later](LICENSE) licence, and you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
