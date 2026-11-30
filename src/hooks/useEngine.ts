'use client';

import { StockfishClient } from '@/lib/engine/stockfish';

let shared: StockfishClient | null = null;
let live: StockfishClient | null = null;

/** The one engine used for reviews and move checks. Created on first use. */
export const sharedEngine = () => (shared ??= new StockfishClient());

/**
 * A second worker for the live lines beside the board, so they appear while a game is
 * still being analysed.
 */
export const liveEngine = () => (live ??= new StockfishClient());
