import type { Metadata } from 'next';
import { ReviewOpener } from '@/features/share/ReviewOpener';
import { openerAddress, reviewMetadata, type Query } from '@/features/share/reviewPage';
import { readTarget } from '@/lib/share/reviewLinks';

interface Props {
  searchParams: Promise<Query>;
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = await searchParams;
  return reviewMetadata(readTarget('p', [], query), query);
}

export default async function PastedReview({ searchParams }: Props) {
  const query = await searchParams;
  return <ReviewOpener address={openerAddress(readTarget('p', [], query), query)} />;
}
