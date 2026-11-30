import type { Metadata } from 'next';
import { ReplayRoute } from '@/features/replay/ReplayRoute';

export const metadata: Metadata = { title: 'Replay a game', robots: { index: false } };

export default function Replay() {
  return <ReplayRoute />;
}
