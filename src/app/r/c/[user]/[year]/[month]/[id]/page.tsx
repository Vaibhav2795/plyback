import type { Metadata } from 'next';
import { ReviewRoute } from '@/features/replay/ReviewRoute';
import { requireReview, reviewMetadata, type Query } from '@/features/share/reviewPage';
import { plyFromQuery, readTarget } from '@/lib/share/reviewLinks';

interface Props {
  params: Promise<{ user: string; year: string; month: string; id: string }>;
  searchParams: Promise<Query>;
}

const target = async ({ params, searchParams }: Props) => {
  const { user, year, month, id } = await params;
  const query = await searchParams;
  return { path: `/r/c/${encodeURIComponent(user)}/${year}/${month}/${id}`, target: readTarget('c', [user, year, month, id], query), query };
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { target: t, query, path } = await target(props);
  return reviewMetadata(t, query, path);
}

export default async function ChesscomReview(props: Props) {
  const { target: t, query } = await target(props);
  return <ReviewRoute target={await requireReview(t)} side={query.side === 'b' ? 'black' : query.side === 'w' ? 'white' : null} ply={plyFromQuery(query)} />;
}
