// SPDX-License-Identifier: GPL-3.0-or-later
// Copies the Stockfish 19 (lite, single-threaded NNUE) engine into /public/engine so it is
// served from your own domain. Runs automatically after `npm install`.
import { mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const src = join('node_modules', 'stockfish', 'bin');
const dest = join('public', 'engine');
mkdirSync(dest, { recursive: true });
for (const f of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) {
  if (!existsSync(join(src, f))) {
    console.warn(`[plyback] missing ${f} in ${src}`);
    continue;
  }
  copyFileSync(join(src, f), join(dest, f));
}
console.log('[plyback] Stockfish engine copied to public/engine');
