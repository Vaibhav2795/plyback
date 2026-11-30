// /r on its own is not a review: home.
import type { NextRequest } from 'next/server';
import { redirectIncomplete } from '@/lib/share/incompleteLinks';

export const GET = (request: NextRequest) => redirectIncomplete(request, '/');
