// plyback.xyz/{Lichess game id}/white or /black, as Lichess links a game from one side.
import { notFound, redirect } from 'next/navigation';
import { lichessShortcut } from '@/lib/share/reviewLinks';

export default async function LichessShortcutSide({ params }: { params: Promise<{ gameId: string; colour: string }> }) {
  const { gameId, colour } = await params;
  const target = lichessShortcut(gameId, colour);
  if (!target) notFound();
  redirect(target);
}
