// plyback.xyz/{Lichess game id}: the same address as on Lichess, opened as a review.
// Plyback's own routes are matched first; anything that isn't a Lichess id is a normal 404.
import { notFound, redirect } from 'next/navigation';
import { lichessShortcut } from '@/lib/share/reviewLinks';

export default async function LichessShortcut({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = await params;
  const target = lichessShortcut(gameId);
  if (!target) notFound();
  redirect(target);
}
