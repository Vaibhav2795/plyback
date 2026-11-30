import type { Metadata } from 'next';
import { Suspense } from 'react';
import Compare from '@/features/compare/Compare';

export const metadata: Metadata = {
  title: 'Compare two chess players',
  description: 'You against your friend, side by side: ratings, openings, accuracy and head-to-head record on Chess.com or Lichess.',
  alternates: { canonical: '/compare' },
};

export default function ComparePage() {
  return (
    <Suspense>
      <Compare />
    </Suspense>
  );
}
