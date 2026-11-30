import type { Metadata } from 'next';
import { GameNotFound } from '@/features/notFound/GameNotFound';

export const metadata: Metadata = { title: "Game couldn't be found", robots: { index: false } };

/** A review link that can't be read, or (for crawlers) whose game doesn't exist: a 404. */
export default function ReviewNotFound() {
  return <GameNotFound />;
}
