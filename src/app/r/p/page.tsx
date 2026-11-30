import type { Metadata } from 'next';
import { ReviewRoute } from '@/features/replay/ReviewRoute';
import { requireReview, reviewMetadata, type Query } from '@/features/share/reviewPage';
import { plyFromQuery, readTarget } from '@/lib/share/reviewLinks';

interface Props {
  searchParams: Promise<Query>;
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = await searchParams;
  return reviewMetadata(readTarget('p', [], query), query, '/r/p');
}

export default async function PastedReview({ searchParams }: Props) {
  const query = await searchParams;
  return (
    <ReviewRoute
      target={await requireReview(readTarget('p', [], query))}
      side={query.side === 'b' ? 'black' : query.side === 'w' ? 'white' : null}
      ply={plyFromQuery(query)}
    />
  );
}
