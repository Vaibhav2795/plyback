import type { Metadata } from 'next';
import { ReviewOpener } from '@/features/share/ReviewOpener';
import { openerAddress, reviewMetadata, type Query } from '@/features/share/reviewPage';
import { readTarget } from '@/lib/share/reviewLinks';

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<Query>;
}

const target = async ({ params, searchParams }: Props) => {
  const { id } = await params;
  const query = await searchParams;
  return { target: readTarget('l', [id], query), query };
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { target: t, query } = await target(props);
  return reviewMetadata(t, query);
}

export default async function LichessReview(props: Props) {
  const { target: t, query } = await target(props);
  return <ReviewOpener address={openerAddress(t, query)} />;
}
