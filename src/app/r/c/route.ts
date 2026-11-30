// /r/c without a username: home.
import type { NextRequest } from 'next/server';
import { redirectIncomplete } from '@/lib/share/incompleteLinks';

export const GET = (request: NextRequest) => redirectIncomplete(request, '/');
