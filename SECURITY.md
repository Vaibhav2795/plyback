# Security policy

## Reporting a vulnerability

Please **don't** open a public issue for security problems.

Report them privately through GitHub: go to the repository's **Security** tab and choose **Report a vulnerability** (GitHub private vulnerability reporting), or use this link:

https://github.com/Vaibhav2795/plyback/security/advisories/new

Please include what you found, how to reproduce it, and what an attacker could do with it. You'll get a reply within a few days, and credit in the fix's release notes if you'd like.

## Scope

Plyback runs entirely in the browser: it reads public data from the Chess.com and Lichess APIs, runs Stockfish locally, and keeps saved reviews in the browser's storage. It has no accounts and no database. Useful reports include, for example:

- cross-site scripting through game data, PGNs or share links;
- share links (`/r/…`) or the preview image route (`/r/og`) being abused to fetch or show unintended content;
- anything that leaks a visitor's data to another site.

## Supported versions

Only the latest version, deployed at https://plyback.xyz, receives fixes.
