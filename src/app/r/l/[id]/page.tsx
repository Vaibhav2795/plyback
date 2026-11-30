import type { Metadata } from 'next';
import { ReviewRoute } from '@/features/replay/ReviewRoute';
import { requireReview, reviewMetadata, type Query } from '@/features/share/reviewPage';
import { plyFromQuery, readTarget } from '@/lib/share/reviewLinks';

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<Query>;
}

const target = async ({ params, searchParams }: Props) => {
  const { id } = await params;
  const query = await searchParams;
  return { path: `/r/l/${id}`, target: readTarget('l', [id], query), query };
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { target: t, query, path } = await target(props);
  return reviewMetadata(t, query, path);
}

export default async function LichessReview(props: Props) {
  const { target: t, query } = await target(props);
  return <ReviewRoute target={await requireReview(t)} side={query.side === 'b' ? 'black' : query.side === 'w' ? 'white' : null} ply={plyFromQuery(query)} />;
}
