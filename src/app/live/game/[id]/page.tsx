import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LiveLichessGame } from '@/features/live/viewer/LiveViewers';

export const metadata: Metadata = { title: 'Live game', robots: { index: false, follow: true } };

export default async function LiveGamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9]{8}$/.test(id)) notFound();
  return <LiveLichessGame id={id} />;
}
