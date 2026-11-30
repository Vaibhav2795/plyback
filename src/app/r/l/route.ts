// /r/l without a game id: home.
import type { NextRequest } from 'next/server';
import { redirectIncomplete } from '@/lib/share/incompleteLinks';

export const GET = (request: NextRequest) => redirectIncomplete(request, '/');
