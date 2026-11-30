// /r/c/{user}/{yyyy}: a review link missing its month and game id. The player's page is the best guess.
import type { NextRequest } from 'next/server';
import { playerPathFor, redirectIncomplete } from '@/lib/share/incompleteLinks';

export async function GET(request: NextRequest, { params }: { params: Promise<{ user: string }> }) {
  const { user } = await params;
  return redirectIncomplete(request, playerPathFor(decodeURIComponent(user)));
}
